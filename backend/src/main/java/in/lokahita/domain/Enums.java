package in.lokahita.domain;

/** The four lifecycle state machines, mirrored exactly in the database enums. */
public final class Enums {
    private Enums() {}

    public enum UserRole { NGO, DONOR, VOLUNTEER, ADMIN }

    public enum VerificationStatus {
        DRAFT, PENDING_VERIFICATION, VERIFIED, REJECTED, RESUBMISSION_REQUIRED
    }

    public enum NeedStatus {
        DRAFT, OPEN, PARTIALLY_FULFILLED, FULFILLED, PROOF_PENDING, CLOSED_VERIFIED
    }

    public enum NeedCategory { FOOD, CLOTHING, EDUCATION, MEDICAL, FUNDS, VOLUNTEER_TIME }

    public enum Urgency {
        HIGH(1.0), MEDIUM(0.6), LOW(0.3);
        private final double weight;
        Urgency(double weight) { this.weight = weight; }
        public double weight() { return weight; }
    }

    public enum DonationStatus { INITIATED, PENDING, SUCCESS, FAILED, REFUNDED }

    public enum VolunteerMatchStatus { SUGGESTED, ACCEPTED, COMPLETED, CANCELLED }

    public enum BadgeTier { NONE, VERIFIED, GOLD }
}
