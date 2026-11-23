package in.lokahita.service;

import in.lokahita.config.LokahitaProperties;
import in.lokahita.domain.Enums;
import in.lokahita.domain.UserAccount;
import in.lokahita.repository.Repositories.UserRepository;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import javax.crypto.SecretKey;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Date;
import java.util.HexFormat;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Registration, login and HS256 JWT issuing.
 * Account types offered at registration: DONOR, NGO, ADMIN.
 */
@Service
public class AuthService {

    private static final int ITERATIONS = 120_000;
    private static final int KEY_LENGTH = 512;

    private final UserRepository users;
    private final LokahitaProperties props;

    public AuthService(UserRepository users, LokahitaProperties props) {
        this.users = users;
        this.props = props;
    }

    public record Registration(String name, String email, String password, String role,
                               String city, List<String> skills, String adminCode) {}

    public record AuthResult(UserAccount user, String token, Instant expiresAt) {}

    @Transactional
    public AuthResult register(Registration req) {
        String email = req.email() == null ? "" : req.email().trim().toLowerCase();
        String name = req.name() == null ? "" : req.name().trim();
        String password = req.password() == null ? "" : req.password();

        if (name.length() < 2) throw bad("Please enter your full name");
        if (!email.matches("^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$")) throw bad("Enter a valid email address");
        if (password.length() < 8) throw bad("Password must be at least 8 characters");

        Enums.UserRole role;
        try {
            role = Enums.UserRole.valueOf(Optional.ofNullable(req.role()).orElse("DONOR").toUpperCase());
        } catch (IllegalArgumentException e) {
            role = Enums.UserRole.DONOR;
        }
        if (role == Enums.UserRole.ADMIN
                && !props.getAdmin().getAccessCode().equalsIgnoreCase(Optional.ofNullable(req.adminCode()).orElse("").trim())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                "A valid operations access code is required for admin accounts");
        }
        if (users.existsByEmailIgnoreCase(email)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "This email is already registered — sign in instead");
        }

        String salt = HexFormat.of().formatHex(randomBytes(16));
        UserAccount user = new UserAccount();
        user.setName(name);
        user.setEmail(email);
        user.setRole(role);
        user.setCity(Optional.ofNullable(req.city()).orElse("Mumbai"));
        user.setSkills(Optional.ofNullable(req.skills()).orElse(List.of()));
        user.setPasswordSalt(salt);
        user.setPasswordHash(hash(password, salt));
        UserAccount saved = users.save(user);

        return issue(saved);
    }

    @Transactional(readOnly = true)
    public AuthResult login(String email, String password) {
        UserAccount user = users.findByEmailIgnoreCase(email == null ? "" : email.trim().toLowerCase())
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid email or password"));

        if (user.getPasswordHash() == null || user.getPasswordSalt() == null
                || !constantTimeEquals(hash(password, user.getPasswordSalt()), user.getPasswordHash())) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid email or password");
        }
        return issue(user);
    }

    private AuthResult issue(UserAccount user) {
        Instant expiry = Instant.now().plus(props.getJwt().getTtlDays(), ChronoUnit.DAYS);
        String token = Jwts.builder()
            .issuer(props.getJwt().getIssuer())
            .subject(user.getId().toString())
            .id(UUID.randomUUID().toString())
            .claim("email", user.getEmail())
            .claim("role", user.getRole().name())
            .claim("name", user.getName())
            .issuedAt(Date.from(Instant.now()))
            .expiration(Date.from(expiry))
            .signWith(signingKey())
            .compact();
        return new AuthResult(user, token, expiry);
    }

    @Transactional(readOnly = true)
    public Optional<UserAccount> resolve(String token) {
        if (token == null || token.isBlank()) return Optional.empty();
        try {
            Claims claims = Jwts.parser()
                .verifyWith(signingKey())
                .requireIssuer(props.getJwt().getIssuer())
                .build()
                .parseSignedClaims(token)
                .getPayload();
            return users.findById(UUID.fromString(claims.getSubject()));
        } catch (Exception e) {
            return Optional.empty();
        }
    }

    public UserAccount require(String token) {
        return resolve(token).orElseThrow(
            () -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Please sign in to continue"));
    }

    public UserAccount requireRole(String token, Enums.UserRole role) {
        UserAccount user = require(token);
        if (user.getRole() != role) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, role.name() + " access required");
        }
        return user;
    }

    private SecretKey signingKey() {
        byte[] raw = props.getJwt().getSecret().getBytes(StandardCharsets.UTF_8);
        byte[] padded = raw.length >= 32 ? raw : java.util.Arrays.copyOf(raw, 32);
        return Keys.hmacShaKeyFor(padded);
    }

    private static String hash(String password, String saltHex) {
        try {
            PBEKeySpec spec = new PBEKeySpec(password.toCharArray(),
                HexFormat.of().parseHex(saltHex), ITERATIONS, KEY_LENGTH);
            SecretKeyFactory factory = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA512");
            return HexFormat.of().formatHex(factory.generateSecret(spec).getEncoded());
        } catch (Exception e) {
            throw new IllegalStateException("Password hashing failed", e);
        }
    }

    private static boolean constantTimeEquals(String a, String b) {
        if (a == null || b == null || a.length() != b.length()) return false;
        int diff = 0;
        for (int i = 0; i < a.length(); i++) diff |= a.charAt(i) ^ b.charAt(i);
        return diff == 0;
    }

    private static byte[] randomBytes(int n) {
        byte[] out = new byte[n];
        new SecureRandom().nextBytes(out);
        return out;
    }

    private static ResponseStatusException bad(String message) {
        return new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, message);
    }
}
