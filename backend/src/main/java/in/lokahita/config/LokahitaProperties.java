package in.lokahita.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

/** Strongly typed binding for the {@code lokahita.*} configuration tree. */
@ConfigurationProperties(prefix = "lokahita")
public class LokahitaProperties {

    private final Jwt jwt = new Jwt();
    private final Admin admin = new Admin();
    private final Ai ai = new Ai();
    private final Razorpay razorpay = new Razorpay();
    private final Proof proof = new Proof();

    public Jwt getJwt() { return jwt; }
    public Admin getAdmin() { return admin; }
    public Ai getAi() { return ai; }
    public Razorpay getRazorpay() { return razorpay; }
    public Proof getProof() { return proof; }

    public static class Jwt {
        private String secret = "lokahita-dev-jwt-secret-do-not-ship";
        private String issuer = "lokahita";
        private int ttlDays = 7;

        public String getSecret() { return secret; }
        public void setSecret(String secret) { this.secret = secret; }
        public String getIssuer() { return issuer; }
        public void setIssuer(String issuer) { this.issuer = issuer; }
        public int getTtlDays() { return ttlDays; }
        public void setTtlDays(int ttlDays) { this.ttlDays = ttlDays; }
    }

    public static class Admin {
        private String accessCode = "LOKAHITA-OPS";
        public String getAccessCode() { return accessCode; }
        public void setAccessCode(String accessCode) { this.accessCode = accessCode; }
    }

    public static class Ai {
        private String baseUrl = "http://localhost:8100";
        private int timeoutMs = 8000;
        public String getBaseUrl() { return baseUrl; }
        public void setBaseUrl(String baseUrl) { this.baseUrl = baseUrl; }
        public int getTimeoutMs() { return timeoutMs; }
        public void setTimeoutMs(int timeoutMs) { this.timeoutMs = timeoutMs; }
    }

    public static class Razorpay {
        private String keyId = "";
        private String keySecret = "";
        public String getKeyId() { return keyId; }
        public void setKeyId(String keyId) { this.keyId = keyId; }
        public String getKeySecret() { return keySecret; }
        public void setKeySecret(String keySecret) { this.keySecret = keySecret; }
    }

    public static class Proof {
        private int windowDays = 14;
        public int getWindowDays() { return windowDays; }
        public void setWindowDays(int windowDays) { this.windowDays = windowDays; }
    }
}
