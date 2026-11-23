package in.lokahita.config;

import in.lokahita.service.NeedLifecycleService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

/**
 * Boot-time index warmup: when the Java service comes up, it asks the Python
 * service to rebuild its FAISS index from PostgreSQL. Best-effort only — the
 * backend must run fine even if the AI tier is temporarily offline.
 */
@Component
public class IndexBootstrap implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(IndexBootstrap.class);

    private final NeedLifecycleService needLifecycle;

    public IndexBootstrap(NeedLifecycleService needLifecycle) {
        this.needLifecycle = needLifecycle;
    }

    @Override
    public void run(ApplicationArguments args) {
        try {
            log.info("Requesting AI-service FAISS reindex at boot...");
            var result = needLifecycle.reindexAll();
            log.info("AI-service reindex response: {}", result);
        } catch (Exception e) {
            log.warn("AI-service reindex skipped (ai-service not reachable yet): {}", e.getMessage());
        }
    }
}
