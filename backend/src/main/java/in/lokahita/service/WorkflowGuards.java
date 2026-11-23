package in.lokahita.service;

import in.lokahita.domain.Enums.*;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;

/**
 * Module 3 — transition guards. The database enforces the enums and check
 * constraints; this class enforces the legal edges between them.
 */
public final class WorkflowGuards {
    private WorkflowGuards() {}

    private static final Map<NeedStatus, List<NeedStatus>> NEED_EDGES = Map.of(
        NeedStatus.DRAFT, List.of(NeedStatus.OPEN),
        NeedStatus.OPEN, List.of(NeedStatus.PARTIALLY_FULFILLED, NeedStatus.FULFILLED, NeedStatus.PROOF_PENDING),
        NeedStatus.PARTIALLY_FULFILLED, List.of(NeedStatus.FULFILLED, NeedStatus.PROOF_PENDING),
        NeedStatus.FULFILLED, List.of(NeedStatus.PROOF_PENDING),
        NeedStatus.PROOF_PENDING, List.of(NeedStatus.CLOSED_VERIFIED),
        NeedStatus.CLOSED_VERIFIED, List.of()
    );

    private static final Map<VerificationStatus, List<VerificationStatus>> VERIFICATION_EDGES = Map.of(
        VerificationStatus.DRAFT, List.of(VerificationStatus.PENDING_VERIFICATION),
        VerificationStatus.PENDING_VERIFICATION,
            List.of(VerificationStatus.VERIFIED, VerificationStatus.REJECTED, VerificationStatus.RESUBMISSION_REQUIRED),
        VerificationStatus.VERIFIED, List.of(),
        VerificationStatus.REJECTED, List.of(VerificationStatus.RESUBMISSION_REQUIRED),
        VerificationStatus.RESUBMISSION_REQUIRED, List.of(VerificationStatus.PENDING_VERIFICATION)
    );

    private static final Map<DonationStatus, List<DonationStatus>> DONATION_EDGES = Map.of(
        DonationStatus.INITIATED, List.of(DonationStatus.PENDING, DonationStatus.FAILED, DonationStatus.SUCCESS),
        DonationStatus.PENDING, List.of(DonationStatus.SUCCESS, DonationStatus.FAILED),
        DonationStatus.SUCCESS, List.of(DonationStatus.REFUNDED),
        DonationStatus.FAILED, List.of(),
        DonationStatus.REFUNDED, List.of()
    );

    public static void assertNeedTransition(NeedStatus from, NeedStatus to) {
        if (!NEED_EDGES.getOrDefault(from, List.of()).contains(to)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                "Illegal need transition: " + from + " -> " + to);
        }
    }

    public static void assertVerificationTransition(VerificationStatus from, VerificationStatus to) {
        if (!VERIFICATION_EDGES.getOrDefault(from, List.of()).contains(to)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                "Illegal verification transition: " + from + " -> " + to);
        }
    }

    public static void assertDonationTransition(DonationStatus from, DonationStatus to) {
        if (!DONATION_EDGES.getOrDefault(from, List.of()).contains(to)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                "Illegal donation transition: " + from + " -> " + to);
        }
    }

    /** Module 3.1 guard: unverified organisations may never request money. */
    public static void assertFundsAllowed(boolean ngoVerified, NeedCategory category) {
        if (category == NeedCategory.FUNDS && !ngoVerified) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                "Unverified NGOs cannot post monetary (FUNDS) requests. Complete verification first.");
        }
    }
}
