package in.lokahita.service;

import in.lokahita.domain.Enums;
import in.lokahita.domain.Ngo;
import in.lokahita.domain.NgoVerification;
import in.lokahita.repository.Repositories.NgoRepository;
import in.lokahita.repository.Repositories.NgoVerificationRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Module 3.1 — verification intake and the admin review transition. */
@Service
public class NgoVerificationService {

    private final NgoVerificationRepository verifications;
    private final NgoRepository ngos;
    private final AiGatewayService ai;

    public NgoVerificationService(NgoVerificationRepository verifications, NgoRepository ngos, AiGatewayService ai) {
        this.verifications = verifications;
        this.ngos = ngos;
        this.ai = ai;
    }

    /** Submit documents: runs the AI pre-screen, then DRAFT -> PENDING_VERIFICATION. */
    @Transactional
    public NgoVerification submit(UUID ownerUserId, Map<String, Object> body) {
        String registeredName = String.valueOf(body.get("registeredName"));

        Ngo ngo = ngos.findByUserId(ownerUserId).orElseGet(() -> {
            Ngo created = new Ngo();
            created.setUserId(ownerUserId);
            created.setName(String.valueOf(body.getOrDefault("orgName", registeredName)));
            created.setRegisteredName(registeredName);
            created.setMission(String.valueOf(body.getOrDefault("mission", "")));
            created.setCity(String.valueOf(body.getOrDefault("city", "Mumbai")));
            created.setLat(19.076f);
            created.setLng(72.8777f);
            return ngos.save(created);
        });

        Map<String, Object> screen = ai.verifyDocument(body);

        NgoVerification record = new NgoVerification();
        record.setNgoId(ngo.getId());
        record.setDarpanId(String.valueOf(body.get("darpanId")).toUpperCase());
        record.setPanNumber(String.valueOf(body.get("panNumber")).toUpperCase());
        record.setDoc80gUrl((String) body.get("doc80gUrl"));
        record.setDocPanUrl((String) body.get("docPanUrl"));
        record.setDocRegCertUrl((String) body.get("docRegCertUrl"));
        record.setBankAccountNumber((String) body.get("bankAccountNumber"));
        record.setBankIfsc((String) body.get("bankIfsc"));
        record.setBankAccountHolderName((String) body.get("bankAccountHolderName"));
        if (screen != null) {
            Object score = screen.get("fuzzy_match_score");
            if (score instanceof Number n) record.setAiFuzzyMatchScore(n.floatValue());
            record.setAiOcrText(String.valueOf(screen.getOrDefault("ocr_text", "")));
        }

        WorkflowGuards.assertVerificationTransition(
            Enums.VerificationStatus.DRAFT, Enums.VerificationStatus.PENDING_VERIFICATION);
        record.setStatus(Enums.VerificationStatus.PENDING_VERIFICATION);

        return verifications.save(record);
    }

    /** APPROVE issues the badge; REJECT and REQUEST_RESUBMISSION record a reason. */
    @Transactional
    public NgoVerification review(UUID verificationId, String action, String reason) {
        NgoVerification record = verifications.findById(verificationId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Verification not found"));

        Enums.VerificationStatus target = switch (action == null ? "" : action.toUpperCase()) {
            case "APPROVE" -> Enums.VerificationStatus.VERIFIED;
            case "REJECT" -> Enums.VerificationStatus.REJECTED;
            case "REQUEST_RESUBMISSION" -> Enums.VerificationStatus.RESUBMISSION_REQUIRED;
            default -> throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                "action must be APPROVE, REJECT or REQUEST_RESUBMISSION");
        };
        if (target != Enums.VerificationStatus.VERIFIED && (reason == null || reason.isBlank())) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                "A reason is required for rejection or resubmission");
        }

        WorkflowGuards.assertVerificationTransition(record.getStatus(), target);
        record.setStatus(target);
        record.setRejectionReason(target == Enums.VerificationStatus.VERIFIED ? null : reason);
        record.setReviewedAt(OffsetDateTime.now());

        Ngo ngo = ngos.findById(record.getNgoId()).orElseThrow();
        ngo.setVerified(target == Enums.VerificationStatus.VERIFIED);
        ngo.setBadge(target == Enums.VerificationStatus.VERIFIED ? Enums.BadgeTier.VERIFIED : Enums.BadgeTier.NONE);
        ngos.save(ngo);

        return verifications.save(record);
    }

    @Transactional(readOnly = true)
    public List<NgoVerification> queue() {
        return verifications.findQueue();
    }
}
