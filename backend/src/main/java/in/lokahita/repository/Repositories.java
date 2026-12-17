package in.lokahita.repository;

import in.lokahita.domain.*;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Spring Data JPA repositories — Hibernate generates the implementations. */
public final class Repositories {
    private Repositories() {}

    public interface UserRepository extends JpaRepository<UserAccount, UUID> {
        Optional<UserAccount> findByEmailIgnoreCase(String email);
        boolean existsByEmailIgnoreCase(String email);
    }

    public interface NgoRepository extends JpaRepository<Ngo, UUID> {
        Optional<Ngo> findByUserId(UUID userId);
        List<Ngo> findByVerifiedTrue();
    }

    public interface NgoVerificationRepository extends JpaRepository<NgoVerification, UUID> {
        List<NgoVerification> findByNgoIdOrderByCreatedAtDesc(UUID ngoId);
        List<NgoVerification> findAllByOrderByCreatedAtDesc();

        default List<NgoVerification> findQueue() {
            return findAllByOrderByCreatedAtDesc().stream()
                .sorted(Comparator.comparingInt(v ->
                    v.getStatus() == Enums.VerificationStatus.PENDING_VERIFICATION ? 0 :
                    v.getStatus() == Enums.VerificationStatus.RESUBMISSION_REQUIRED ? 1 : 2))
                .toList();
        }
    }

    public interface NeedRepository extends JpaRepository<Need, UUID> {
        List<Need> findByNgoIdOrderByCreatedAtDesc(UUID ngoId);
        List<Need> findByStatusInOrderByCreatedAtDesc(Collection<Enums.NeedStatus> statuses);
        List<Need> findByIdNotAndStatusIn(UUID excludeId, Collection<Enums.NeedStatus> statuses);

        default List<Need> findOpenNeeds() {
            return findByStatusInOrderByCreatedAtDesc(List.of(Enums.NeedStatus.OPEN, Enums.NeedStatus.PARTIALLY_FULFILLED));
        }

        default List<Need> findCandidatesExcluding(UUID excludeId) {
            return findByIdNotAndStatusIn(excludeId, List.of(Enums.NeedStatus.OPEN, Enums.NeedStatus.PARTIALLY_FULFILLED));
        }
    }

    public interface DonationRepository extends JpaRepository<Donation, UUID> {
        Optional<Donation> findByRazorpayOrderId(String orderId);
        List<Donation> findByNeedIdOrderByCreatedAtDesc(UUID needId);
        List<Donation> findByDonorIdOrderByCreatedAtDesc(UUID donorId);
        List<Donation> findByNgoIdOrderByCreatedAtDesc(UUID ngoId);
        long countByStatus(Enums.DonationStatus status);

        default long countSuccessful() {
            return countByStatus(Enums.DonationStatus.SUCCESS);
        }
    }
}
