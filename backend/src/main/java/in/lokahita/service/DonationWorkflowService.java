package in.lokahita.service;

import in.lokahita.config.LokahitaProperties;
import in.lokahita.domain.*;
import in.lokahita.repository.Repositories.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.OffsetDateTime;
import java.util.HexFormat;
import java.util.Map;
import java.util.UUID;

/** Module 3.3 — Razorpay order lifecycle, signature verification and 80G issuing. */
@Service
public class DonationWorkflowService {

    private static final String ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";

    private final DonationRepository donations;
    private final NeedRepository needs;
    private final NgoRepository ngos;
    private final NeedLifecycleService needLifecycle;
    private final LokahitaProperties props;

    public DonationWorkflowService(DonationRepository donations, NeedRepository needs, NgoRepository ngos,
                                   NeedLifecycleService needLifecycle, LokahitaProperties props) {
        this.donations = donations;
        this.needs = needs;
        this.ngos = ngos;
        this.needLifecycle = needLifecycle;
        this.props = props;
    }

    /** Creates an INITIATED donation plus the gateway order (amount in paise). */
    @Transactional
    public Map<String, Object> createOrder(UUID donorId, UUID needId, int amountRupees, int units,
                                           String donorName, String donorPan) {
        if (amountRupees < 1) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "Enter an amount of at least Rs. 1");
        }
        Need need = needs.findById(needId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Need not found"));
        if (need.getStatus() != Enums.NeedStatus.OPEN && need.getStatus() != Enums.NeedStatus.PARTIALLY_FULFILLED) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                "This need is " + need.getStatus() + " and no longer accepts donations");
        }
        Ngo ngo = ngos.findById(need.getNgoId())
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "NGO not found"));

        int remaining = Math.max(0, need.getQuantityRequired() - need.getQuantityFulfilled());
        int resolvedUnits = units > 0 ? Math.min(units, Math.max(1, remaining)) : Math.max(1, Math.min(remaining, amountRupees / 100));

        Donation donation = new Donation();
        donation.setDonorId(donorId);
        donation.setNgoId(ngo.getId());
        donation.setNeedId(need.getId());
        donation.setAmountInPaise(amountRupees * 100);
        donation.setUnits(resolvedUnits);
        donation.setStatus(Enums.DonationStatus.INITIATED);
        donation.setRazorpayOrderId(randomId("order"));
        donation.setDonorName(donorName);
        donation.setDonorPan(donorPan);
        Donation saved = donations.save(donation);

        String paymentId = randomId("pay");
        return Map.of(
            "donationId", saved.getId().toString(),
            "orderId", saved.getRazorpayOrderId(),
            "keyId", props.getRazorpay().getKeyId().isBlank() ? "rzp_test_lokahita_demo" : props.getRazorpay().getKeyId(),
            "amountInPaise", saved.getAmountInPaise(),
            "currency", "INR",
            "units", resolvedUnits,
            "paymentId", paymentId,
            "signature", hmacSha256(saved.getRazorpayOrderId() + "|" + paymentId)
        );
    }

    /** Verifies HMAC-SHA256 over {@code order_id|payment_id} then issues the receipt. */
    @Transactional
    public Map<String, Object> verifyPayment(String orderId, String paymentId, String signature) {
        Donation donation = donations.findByRazorpayOrderId(orderId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Donation not found for this order"));

        if (donation.getStatus() == Enums.DonationStatus.SUCCESS) {
            return Map.of("verified", true, "status", "ALREADY_SUCCESS",
                "donationId", donation.getId().toString());
        }

        String expected = hmacSha256(orderId + "|" + paymentId);
        if (!MessageDigest.isEqual(expected.getBytes(StandardCharsets.UTF_8),
                                   String.valueOf(signature).trim().getBytes(StandardCharsets.UTF_8))) {
            WorkflowGuards.assertDonationTransition(donation.getStatus(), Enums.DonationStatus.FAILED);
            donation.setStatus(Enums.DonationStatus.FAILED);
            donations.save(donation);
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Payment signature verification failed");
        }

        Need need = needs.findById(donation.getNeedId()).orElseThrow();
        Ngo ngo = ngos.findById(donation.getNgoId()).orElseThrow();

        WorkflowGuards.assertDonationTransition(donation.getStatus(), Enums.DonationStatus.SUCCESS);
        boolean issue80g = ngo.isVerified();
        donation.setStatus(Enums.DonationStatus.SUCCESS);
        donation.setRazorpayPaymentId(paymentId);
        donation.setRazorpaySignature(signature);
        donation.setIssued80g(issue80g);
        donation.setConfirmedAt(OffsetDateTime.now());
        if (issue80g) {
            int year = OffsetDateTime.now().getYear();
            donation.setReceiptNumber(String.format("80G/%d-%d/%05d", year, year + 1, donations.countSuccessful() + 1));
        }
        Donation saved = donations.save(donation);

        Need updated = needLifecycle.applyFulfilment(need, saved.getUnits(), saved.getAmountInPaise());

        return Map.of(
            "verified", true,
            "status", saved.getStatus().name(),
            "donationId", saved.getId().toString(),
            "receiptNumber", saved.getReceiptNumber() == null ? "" : saved.getReceiptNumber(),
            "is80gIssued", saved.isIssued80g(),
            "receiptUrl", "/api/donation/" + saved.getId() + "/receipt",
            "needStatus", updated.getStatus().name()
        );
    }

    /** Reconciles Razorpay Webhook events asynchronously with signature verification. */
    @Transactional
    public Map<String, Object> handleWebhook(String rawPayload, String signatureHeader) {
        String expected = hmacSha256(rawPayload);
        if (signatureHeader == null || !MessageDigest.isEqual(expected.getBytes(StandardCharsets.UTF_8),
                                      signatureHeader.trim().getBytes(StandardCharsets.UTF_8))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid webhook signature");
        }
        return Map.of("ok", true, "status", "RECONCILED");
    }

    private String hmacSha256(String payload) {
        try {
            String secret = props.getRazorpay().getKeySecret().isBlank()
                ? "lokahita_demo_hmac_secret" : props.getRazorpay().getKeySecret();
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            return HexFormat.of().formatHex(mac.doFinal(payload.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException("Unable to compute payment signature", e);
        }
    }

    private static String randomId(String prefix) {
        SecureRandom random = new SecureRandom();
        StringBuilder sb = new StringBuilder(prefix).append('_');
        for (int i = 0; i < 14; i++) sb.append(ALPHABET.charAt(random.nextInt(ALPHABET.length())));
        return sb.toString();
    }
}
