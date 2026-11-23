package in.lokahita.domain;

import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.OffsetDateTime;
import java.util.UUID;

@Entity
@Table(name = "ngo_verifications")
public class NgoVerification {

    @Id
    @GeneratedValue
    @Column(columnDefinition = "uuid")
    private UUID id;

    @Column(name = "ngo_id", nullable = false, columnDefinition = "uuid")
    private UUID ngoId;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(nullable = false, columnDefinition = "verification_status")
    private Enums.VerificationStatus status = Enums.VerificationStatus.DRAFT;

    @Column(name = "darpan_id", length = 40)
    private String darpanId;

    @Column(name = "pan_number", length = 16)
    private String panNumber;

    @Column(name = "doc_80g_url", columnDefinition = "text")
    private String doc80gUrl;

    @Column(name = "doc_pan_url", columnDefinition = "text")
    private String docPanUrl;

    @Column(name = "doc_reg_cert_url", columnDefinition = "text")
    private String docRegCertUrl;

    @Column(name = "bank_account_number", length = 30)
    private String bankAccountNumber;

    @Column(name = "bank_ifsc", length = 16)
    private String bankIfsc;

    @Column(name = "bank_account_holder_name", length = 220)
    private String bankAccountHolderName;

    @Column(name = "ai_fuzzy_match_score")
    private Float aiFuzzyMatchScore;

    @Column(name = "ai_ocr_text", columnDefinition = "text")
    private String aiOcrText;

    @Column(name = "rejection_reason", columnDefinition = "text")
    private String rejectionReason;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt = OffsetDateTime.now();

    @Column(name = "reviewed_at")
    private OffsetDateTime reviewedAt;

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public UUID getNgoId() { return ngoId; }
    public void setNgoId(UUID ngoId) { this.ngoId = ngoId; }
    public Enums.VerificationStatus getStatus() { return status; }
    public void setStatus(Enums.VerificationStatus status) { this.status = status; }
    public String getDarpanId() { return darpanId; }
    public void setDarpanId(String darpanId) { this.darpanId = darpanId; }
    public String getPanNumber() { return panNumber; }
    public void setPanNumber(String panNumber) { this.panNumber = panNumber; }
    public String getDoc80gUrl() { return doc80gUrl; }
    public void setDoc80gUrl(String doc80gUrl) { this.doc80gUrl = doc80gUrl; }
    public String getDocPanUrl() { return docPanUrl; }
    public void setDocPanUrl(String docPanUrl) { this.docPanUrl = docPanUrl; }
    public String getDocRegCertUrl() { return docRegCertUrl; }
    public void setDocRegCertUrl(String docRegCertUrl) { this.docRegCertUrl = docRegCertUrl; }
    public String getBankAccountNumber() { return bankAccountNumber; }
    public void setBankAccountNumber(String bankAccountNumber) { this.bankAccountNumber = bankAccountNumber; }
    public String getBankIfsc() { return bankIfsc; }
    public void setBankIfsc(String bankIfsc) { this.bankIfsc = bankIfsc; }
    public String getBankAccountHolderName() { return bankAccountHolderName; }
    public void setBankAccountHolderName(String v) { this.bankAccountHolderName = v; }
    public Float getAiFuzzyMatchScore() { return aiFuzzyMatchScore; }
    public void setAiFuzzyMatchScore(Float v) { this.aiFuzzyMatchScore = v; }
    public String getAiOcrText() { return aiOcrText; }
    public void setAiOcrText(String aiOcrText) { this.aiOcrText = aiOcrText; }
    public String getRejectionReason() { return rejectionReason; }
    public void setRejectionReason(String rejectionReason) { this.rejectionReason = rejectionReason; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(OffsetDateTime createdAt) { this.createdAt = createdAt; }
    public OffsetDateTime getReviewedAt() { return reviewedAt; }
    public void setReviewedAt(OffsetDateTime reviewedAt) { this.reviewedAt = reviewedAt; }
}
