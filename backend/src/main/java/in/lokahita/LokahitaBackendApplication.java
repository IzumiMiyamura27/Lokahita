package in.lokahita;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;
import org.springframework.data.jpa.repository.config.EnableJpaRepositories;

/**
 * Lokahita core backend.
 *
 * Responsibilities:
 *  - Owns the four lifecycle state machines (verification, need, donation, volunteer match)
 *  - Persists them through Hibernate/JPA against PostgreSQL
 *  - Issues and validates HS256 JWT sessions
 *  - Bridges to the Python FastAPI service for every AI operation
 */
@SpringBootApplication
@ConfigurationPropertiesScan
@EnableJpaRepositories(basePackages = "in.lokahita.repository", considerNestedRepositories = true)
public class LokahitaBackendApplication {
    public static void main(String[] args) {
        SpringApplication.run(LokahitaBackendApplication.class, args);
    }
}
