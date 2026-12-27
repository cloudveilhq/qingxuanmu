require('./smoke-timeout.cjs').install();
// Deletion is immediate in round 2; destructive purge retains owned confirmation.
require('./desktop-round2-smoke.cjs');
