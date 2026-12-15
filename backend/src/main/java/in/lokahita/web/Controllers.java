package in.lokahita.web;

import in.lokahita.domain.Enums;
import in.lokahita.domain.Need;
import in.lokahita.domain.NgoVerification;
import in.lokahita.domain.UserAccount;
import in.lokahita.service.*;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** HTTP surface of the Spring Boot core backend. */
public final class Controllers {
    private Controllers() {
    }

    static final String COOKIE = "lokahita_session";

    static void writeSessionCookie(HttpServletResponse response, String token, Instant expiresAt) {
        long maxAge = Math.max(0, Duration.between(Instant.now(), expiresAt).getSeconds());
        response.addHeader("Set-Cookie",
                COOKIE + "=" + token + "; Path=/; HttpOnly; SameSite=Lax; Max-Age=" + maxAge);
    }

    static Map<String, Object> publicUser(UserAccount u) {
        return Map.of(
                "id", u.getId().toString(),
                "name", u.getName(),
                "email", u.getEmail(),
                "role", u.getRole().name(),
                "city", u.getCity() == null ? "" : u.getCity(),
                "skills", u.getSkills());
    }

    /* ----------------------------- auth ----------------------------- */

    @RestController
    @RequestMapping("/api/auth")
    public static class AuthController {
        private final AuthService auth;

        public AuthController(AuthService auth) {
            this.auth = auth;
        }

        @PostMapping("/register")
        @SuppressWarnings("unchecked")
        public ResponseEntity<Map<String, Object>> register(@RequestBody Map<String, Object> body,
                HttpServletResponse response) {
            AuthService.AuthResult result = auth.register(new AuthService.Registration(
                    (String) body.get("name"),
                    (String) body.get("email"),
                    (String) body.get("password"),
                    (String) body.get("role"),
                    (String) body.get("city"),
                    (List<String>) body.getOrDefault("skills", List.of()),
                    (String) body.get("adminCode")));
            writeSessionCookie(response, result.token(), result.expiresAt());
            return ResponseEntity.status(HttpStatus.CREATED)
                    .body(Map.of("user", publicUser(result.user())));
        }

        @PostMapping("/login")
        public Map<String, Object> login(@RequestBody Map<String, String> body, HttpServletResponse response) {
            AuthService.AuthResult result = auth.login(body.get("email"), body.get("password"));
            writeSessionCookie(response, result.token(), result.expiresAt());
            return Map.of("user", publicUser(result.user()));
        }

        @PostMapping("/logout")
        public Map<String, Object> logout(HttpServletResponse response) {
            response.addHeader("Set-Cookie", COOKIE + "=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0");
            return Map.of("ok", true);
        }

        @GetMapping("/me")
        public Map<String, Object> me(@CookieValue(name = COOKIE, required = false) String token) {
            return Map.of("user", publicUser(auth.require(token)));
        }
    }

    /* ----------------------------- needs ----------------------------- */

    @RestController
    @RequestMapping("/api/needs")
    public static class NeedController {
        private final NeedLifecycleService lifecycle;
        private final AuthService auth;

        public NeedController(NeedLifecycleService lifecycle, AuthService auth) {
            this.lifecycle = lifecycle;
            this.auth = auth;
        }

        @GetMapping
        public Map<String, Object> list() {
            List<Need> open = lifecycle.openNeeds();
            return Map.of("needs", open);
        }

        @PostMapping("/preview")
        public Map<String, Object> preview(@RequestBody Map<String, String> body) {
            return lifecycle.preview(body.get("rawText"));
        }

        @PostMapping
        public ResponseEntity<Need> publish(@CookieValue(name = COOKIE, required = false) String token,
                @RequestBody Map<String, Object> body) {
            auth.requireRole(token, Enums.UserRole.NGO);
            UUID ngoId = UUID.fromString(String.valueOf(body.get("ngoId")));
            return ResponseEntity.status(HttpStatus.CREATED).body(lifecycle.publish(ngoId, body));
        }

        @PostMapping("/{id}/proof")
        @SuppressWarnings("unchecked")
        public Need submitProof(@CookieValue(name = COOKIE, required = false) String token,
                @PathVariable UUID id,
                @RequestBody Map<String, Object> body) {
            auth.requireRole(token, Enums.UserRole.NGO);
            return lifecycle.submitProof(id,
                    (List<String>) body.getOrDefault("invoices", List.of()),
                    (List<String>) body.getOrDefault("photos", List.of()));
        }
    }

    /* --------------------------- donations --------------------------- */

    @RestController
    @RequestMapping("/api/donation")
    public static class DonationController {
        private final DonationWorkflowService donationWorkflow;
        private final AuthService auth;

        public DonationController(DonationWorkflowService donationWorkflow, AuthService auth) {
            this.donationWorkflow = donationWorkflow;
            this.auth = auth;
        }

        /** Donations require an authenticated account — no anonymous giving. */
        @PostMapping("/create-order")
        public Map<String, Object> createOrder(@CookieValue(name = COOKIE, required = false) String token,
                @RequestBody Map<String, Object> body) {
            UserAccount donor = auth.require(token);
            return donationWorkflow.createOrder(
                    donor.getId(),
                    UUID.fromString(String.valueOf(body.get("needId"))),
                    ((Number) body.getOrDefault("amountRupees", 0)).intValue(),
                    ((Number) body.getOrDefault("units", 0)).intValue(),
                    (String) body.getOrDefault("donorName", donor.getName()),
                    (String) body.get("donorPan"));
        }

        @PostMapping("/verify-payment")
        public Map<String, Object> verify(@CookieValue(name = COOKIE, required = false) String token,
                @RequestBody Map<String, String> body) {
            auth.require(token);
            return donationWorkflow.verifyPayment(body.get("orderId"), body.get("paymentId"), body.get("signature"));
        }

        @PostMapping("/webhooks/razorpay")
        public Map<String, Object> webhook(@RequestHeader(value = "x-razorpay-signature", required = false) String signature,
                @RequestBody String rawPayload) {
            return donationWorkflow.handleWebhook(rawPayload, signature);
        }
    }

    /* ------------------------ admin verification ---------------------- */

    @RestController
    @RequestMapping("/api")
    public static class AdminVerificationController {
        private final NgoVerificationService verificationService;
        private final AuthService auth;

        public AdminVerificationController(NgoVerificationService verificationService, AuthService auth) {
            this.verificationService = verificationService;
            this.auth = auth;
        }

        @PostMapping("/verifications")
        public ResponseEntity<NgoVerification> submit(@CookieValue(name = COOKIE, required = false) String token,
                @RequestBody Map<String, Object> body) {
            UserAccount owner = auth.requireRole(token, Enums.UserRole.NGO);
            return ResponseEntity.status(HttpStatus.CREATED)
                    .body(verificationService.submit(owner.getId(), body));
        }

        @GetMapping("/verifications")
        public Map<String, Object> queue(@CookieValue(name = COOKIE, required = false) String token) {
            auth.requireRole(token, Enums.UserRole.ADMIN);
            return Map.of("verifications", verificationService.queue());
        }

        @PostMapping("/admin/verifications/{id}/review")
        public Map<String, Object> review(@CookieValue(name = COOKIE, required = false) String token,
                @PathVariable UUID id,
                @RequestBody Map<String, String> body) {
            auth.requireRole(token, Enums.UserRole.ADMIN);
            return Map.of("verification",
                    verificationService.review(id, body.get("action"), body.get("reason")));
        }
    }

    /* ------------------------------ AI -------------------------------- */

    @RestController
    @RequestMapping("/api/ai")
    public static class AiController {
        private final AiGatewayService ai;
        private final NeedLifecycleService needLifecycle;

        public AiController(AiGatewayService ai, NeedLifecycleService needLifecycle) {
            this.ai = ai;
            this.needLifecycle = needLifecycle;
        }

        /**
         * Spring Boot forwards the user message to FastAPI and returns the RAG reply.
         */
        @PostMapping("/match-search")
        public Map<String, Object> matchSearch(@RequestBody Map<String, Object> body) {
            return ai.matchSearch(body);
        }

        @PostMapping("/extract")
        public Map<String, Object> extract(@RequestBody Map<String, String> body) {
            return ai.extractNeed(body.get("rawText"));
        }

        @PostMapping("/verify-document")
        public Map<String, Object> verifyDocument(@RequestBody Map<String, Object> body) {
            return ai.verifyDocument(body);
        }

        @PostMapping("/predict-fulfilment")
        public Map<String, Object> predictFulfilment(@RequestBody Map<String, Object> body) {
            return ai.predictFulfilment(body);
        }

        @PostMapping("/reindex")
        public Map<String, Object> reindex() {
            return needLifecycle.reindexAll();
        }
    }

    @RestController
    public static class HealthController {
        @GetMapping("/api/health")
        public Map<String, Object> health() {
            return Map.of("ok", true, "service", "lokahita-backend");
        }
    }
}
