import { registerAdminMonographLifecycleTests } from './admin-monograph-lifecycle.test';
import { registerScholarReaderWorkflowTests } from './scholar-reader-workflow.test';
import { registerAdversarialSecurityAuditTests } from './adversarial-security-audit.test';
import { registerCatalogFilteringWorkflowTests } from './catalog-filtering-workflow.test';

export function registerTier4Suites(): void {
  registerAdminMonographLifecycleTests();
  registerScholarReaderWorkflowTests();
  registerAdversarialSecurityAuditTests();
  registerCatalogFilteringWorkflowTests();
}
