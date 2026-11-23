package in.lokahita.repository;

import in.lokahita.domain.*;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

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

        @Query("select v from NgoVerification v order by " +
               "case when v.status = in.lokahita.domain.Enums$VerificationStatus.PENDING_VERIFICATION then 0 " +
               "when v.status = in.lokahita.domain.Enums$VerificationStatus.RESUBMISSION_REQUIRED then 1 else 2 end, " +
               "v.createdAt desc")
        List<NgoVerification> findQueue();
    }

    public interface NeedRepository extends JpaRepository<Need, UUID> {
        List<Need> findByNgoIdOrderByCreatedAtDesc(UUID ngoId);

        @Query("select n from Need n where n.status in " +
               "(in.lokahita.domain.Enums$NeedStatus.OPEN, in.lokahita.domain.Enums$NeedStatus.PARTIALLY_FULFILLED) " +
               "order by n.createdAt desc")
        List<Need> findOpenNeeds();

        @Query("select n from Need n where n.id <> :excludeId and n.status in " +
               "(in.lokahita.domain.Enums$NeedStatus.OPEN, in.lokahita.domain.Enums$NeedStatus.PARTIALLY_FULFILLED)")
        List<Need> findCandidatesExcluding(@Param("excludeId") UUID excludeId);
    }

    public interface DonationRepository extends JpaRepository<Donation, UUID> {
        Optional<Donation> findByRazorpayOrderId(String orderId);
        List<Donation> findByNeedIdOrderByCreatedAtDesc(UUID needId);
        List<Donation> findByDonorIdOrderByCreatedAtDesc(UUID donorId);
        List<Donation> findByNgoIdOrderByCreatedAtDesc(UUID ngoId);

        @Query("select count(d) from Donation d where d.status = in.lokahita.domain.Enums$DonationStatus.SUCCESS")
        long countSuccessful();
    }
}
