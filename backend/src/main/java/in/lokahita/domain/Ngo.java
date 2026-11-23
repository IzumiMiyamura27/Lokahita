package in.lokahita.domain;

import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.OffsetDateTime;
import java.util.UUID;

@Entity
@Table(name = "ngos")
public class Ngo {

    @Id
    @GeneratedValue
    @Column(columnDefinition = "uuid")
    private UUID id;

    @Column(name = "user_id", columnDefinition = "uuid")
    private UUID userId;

    @Column(nullable = false, length = 180)
    private String name;

    @Column(name = "registered_name", nullable = false, length = 220)
    private String registeredName;

    @Column(columnDefinition = "text")
    private String mission;

    @Column(nullable = false, length = 120)
    private String city;

    @Column(nullable = false)
    private Float lat;

    @Column(nullable = false)
    private Float lng;

    @Column(name = "is_verified", nullable = false)
    private boolean verified = false;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(name = "badge", nullable = false, columnDefinition = "badge_tier")
    private Enums.BadgeTier badge = Enums.BadgeTier.NONE;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt = OffsetDateTime.now();

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public UUID getUserId() { return userId; }
    public void setUserId(UUID userId) { this.userId = userId; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getRegisteredName() { return registeredName; }
    public void setRegisteredName(String registeredName) { this.registeredName = registeredName; }
    public String getMission() { return mission; }
    public void setMission(String mission) { this.mission = mission; }
    public String getCity() { return city; }
    public void setCity(String city) { this.city = city; }
    public Float getLat() { return lat; }
    public void setLat(Float lat) { this.lat = lat; }
    public Float getLng() { return lng; }
    public void setLng(Float lng) { this.lng = lng; }
    public boolean isVerified() { return verified; }
    public void setVerified(boolean verified) { this.verified = verified; }
    public Enums.BadgeTier getBadge() { return badge; }
    public void setBadge(Enums.BadgeTier badge) { this.badge = badge; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(OffsetDateTime createdAt) { this.createdAt = createdAt; }
}
