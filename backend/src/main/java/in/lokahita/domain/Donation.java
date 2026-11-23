package in.lokahita.domain;

import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.OffsetDateTime;
import java.util.UUID;

@Entity
@Table(name = "donations")
public class Donation {

    @Id
    @GeneratedValue
    @Column(columnDefinition = "uuid")
    private UUID id;

    @Column(name = "donor_id", nullable = false, columnDefinition = "uuid")
    private UUID donorId;

    @Column(name = "ngo_id", nullable = false, columnDefinition = "uuid")
    private UUID ngoId;

    @Column(name = "need_id", nullable = false, columnDefinition = "uuid")
    private UUID needId;

    @Column(name = "amount_in_paise", nullable = false)
    private Integer amountInPaise;

    @Column(nullable = false)
    private Integer units = 0;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(nullable = false, columnDefinition = "donation_status")
    private Enums.DonationStatus status = Enums.DonationStatus.INITIATED;

    @Column(name = "razorpay_order_id", length = 60)
    private String razorpayOrderId;

    @Column(name = "razorpay_payment_id", length = 60)
    private String razorpayPaymentId;

    @Column(name = "razorpay_signature", columnDefinition = "text")
    private String razorpaySignature;

    @Column(name = "receipt_number", unique = true, length = 60)
    private String receiptNumber;

    @Column(name = "is_80g_issued", nullable = false)
    private boolean issued80g = false;

    @Column(name = "donor_name", length = 180)
    private String donorName;

    @Column(name = "donor_pan", length = 16)
    private String donorPan;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt = OffsetDateTime.now();

    @Column(name = "confirmed_at")
    private OffsetDateTime confirmedAt;

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public UUID getDonorId() { return donorId; }
    public void setDonorId(UUID donorId) { this.donorId = donorId; }
    public UUID getNgoId() { return ngoId; }
    public void setNgoId(UUID ngoId) { this.ngoId = ngoId; }
    public UUID getNeedId() { return needId; }
    public void setNeedId(UUID needId) { this.needId = needId; }
    public Integer getAmountInPaise() { return amountInPaise; }
    public void setAmountInPaise(Integer amountInPaise) { this.amountInPaise = amountInPaise; }
    public Integer getUnits() { return units; }
    public void setUnits(Integer units) { this.units = units; }
    public Enums.DonationStatus getStatus() { return status; }
    public void setStatus(Enums.DonationStatus status) { this.status = status; }
    public String getRazorpayOrderId() { return razorpayOrderId; }
    public void setRazorpayOrderId(String razorpayOrderId) { this.razorpayOrderId = razorpayOrderId; }
    public String getRazorpayPaymentId() { return razorpayPaymentId; }
    public void setRazorpayPaymentId(String razorpayPaymentId) { this.razorpayPaymentId = razorpayPaymentId; }
    public String getRazorpaySignature() { return razorpaySignature; }
    public void setRazorpaySignature(String razorpaySignature) { this.razorpaySignature = razorpaySignature; }
    public String getReceiptNumber() { return receiptNumber; }
    public void setReceiptNumber(String receiptNumber) { this.receiptNumber = receiptNumber; }
    public boolean isIssued80g() { return issued80g; }
    public void setIssued80g(boolean issued80g) { this.issued80g = issued80g; }
    public String getDonorName() { return donorName; }
    public void setDonorName(String donorName) { this.donorName = donorName; }
    public String getDonorPan() { return donorPan; }
    public void setDonorPan(String donorPan) { this.donorPan = donorPan; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(OffsetDateTime createdAt) { this.createdAt = createdAt; }
    public OffsetDateTime getConfirmedAt() { return confirmedAt; }
    public void setConfirmedAt(OffsetDateTime confirmedAt) { this.confirmedAt = confirmedAt; }
}
