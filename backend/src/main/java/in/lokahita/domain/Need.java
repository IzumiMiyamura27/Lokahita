package in.lokahita.domain;

import io.hypersistence.utils.hibernate.type.json.JsonBinaryType;
import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.Type;
import org.hibernate.type.SqlTypes;

import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Entity
@Table(name = "needs")
public class Need {

    @Id
    @GeneratedValue
    @Column(columnDefinition = "uuid")
    private UUID id;

    @Column(name = "ngo_id", nullable = false, columnDefinition = "uuid")
    private UUID ngoId;

    @Column(nullable = false, length = 220)
    private String title;

    @Column(name = "raw_text", nullable = false, columnDefinition = "text")
    private String rawText;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(nullable = false, columnDefinition = "need_category")
    private Enums.NeedCategory category;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(nullable = false, columnDefinition = "urgency")
    private Enums.Urgency urgency = Enums.Urgency.MEDIUM;

    @Column(name = "quantity_required", nullable = false)
    private Integer quantityRequired;

    @Column(name = "quantity_fulfilled", nullable = false)
    private Integer quantityFulfilled = 0;

    @Column(nullable = false, length = 40)
    private String unit = "unit";

    @Column(name = "location_city", nullable = false, length = 120)
    private String locationCity;

    @Column(nullable = false)
    private Float lat;

    @Column(nullable = false)
    private Float lng;

    private OffsetDateTime deadline;

    @Column(name = "proof_due_at")
    private OffsetDateTime proofDueAt;

    @Type(JsonBinaryType.class)
    @Column(name = "required_skills", columnDefinition = "jsonb")
    private List<String> requiredSkills = new ArrayList<>();

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(nullable = false, columnDefinition = "need_status")
    private Enums.NeedStatus status = Enums.NeedStatus.DRAFT;

    @Type(JsonBinaryType.class)
    @Column(name = "proof_invoices_url", columnDefinition = "jsonb")
    private List<String> proofInvoicesUrl = new ArrayList<>();

    @Type(JsonBinaryType.class)
    @Column(name = "proof_photos_url", columnDefinition = "jsonb")
    private List<String> proofPhotosUrl = new ArrayList<>();

    /** 384-dimension SentenceTransformer embedding, mirrored from the AI service. */
    @Column(columnDefinition = "real[]")
    private float[] embedding;

    @Column(name = "raised_in_paise", nullable = false)
    private Integer raisedInPaise = 0;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt = OffsetDateTime.now();

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public UUID getNgoId() { return ngoId; }
    public void setNgoId(UUID ngoId) { this.ngoId = ngoId; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getRawText() { return rawText; }
    public void setRawText(String rawText) { this.rawText = rawText; }
    public Enums.NeedCategory getCategory() { return category; }
    public void setCategory(Enums.NeedCategory category) { this.category = category; }
    public Enums.Urgency getUrgency() { return urgency; }
    public void setUrgency(Enums.Urgency urgency) { this.urgency = urgency; }
    public Integer getQuantityRequired() { return quantityRequired; }
    public void setQuantityRequired(Integer quantityRequired) { this.quantityRequired = quantityRequired; }
    public Integer getQuantityFulfilled() { return quantityFulfilled; }
    public void setQuantityFulfilled(Integer quantityFulfilled) { this.quantityFulfilled = quantityFulfilled; }
    public String getUnit() { return unit; }
    public void setUnit(String unit) { this.unit = unit; }
    public String getLocationCity() { return locationCity; }
    public void setLocationCity(String locationCity) { this.locationCity = locationCity; }
    public Float getLat() { return lat; }
    public void setLat(Float lat) { this.lat = lat; }
    public Float getLng() { return lng; }
    public void setLng(Float lng) { this.lng = lng; }
    public OffsetDateTime getDeadline() { return deadline; }
    public void setDeadline(OffsetDateTime deadline) { this.deadline = deadline; }
    public OffsetDateTime getProofDueAt() { return proofDueAt; }
    public void setProofDueAt(OffsetDateTime proofDueAt) { this.proofDueAt = proofDueAt; }
    public List<String> getRequiredSkills() { return requiredSkills; }
    public void setRequiredSkills(List<String> requiredSkills) { this.requiredSkills = requiredSkills; }
    public Enums.NeedStatus getStatus() { return status; }
    public void setStatus(Enums.NeedStatus status) { this.status = status; }
    public List<String> getProofInvoicesUrl() { return proofInvoicesUrl; }
    public void setProofInvoicesUrl(List<String> proofInvoicesUrl) { this.proofInvoicesUrl = proofInvoicesUrl; }
    public List<String> getProofPhotosUrl() { return proofPhotosUrl; }
    public void setProofPhotosUrl(List<String> proofPhotosUrl) { this.proofPhotosUrl = proofPhotosUrl; }
    public float[] getEmbedding() { return embedding; }
    public void setEmbedding(float[] embedding) { this.embedding = embedding; }
    public Integer getRaisedInPaise() { return raisedInPaise; }
    public void setRaisedInPaise(Integer raisedInPaise) { this.raisedInPaise = raisedInPaise; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(OffsetDateTime createdAt) { this.createdAt = createdAt; }
}
