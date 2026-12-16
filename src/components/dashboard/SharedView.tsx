function SharedView() {
    return (
        <section className="glass-card dashboard-panel" aria-label="Shared files">
            <div>
                <h2 style={{ margin: 0, fontSize: "17px", fontWeight: 700 }}>
                    Shared with me
                </h2>
                <p
                    className="text-muted"
                    style={{ margin: "4px 0 0", fontSize: "13.5px" }}
                >
                    Files shared with your account by other OmniLink members will appear here.
                </p>
            </div>

            <div className="dash-alert is-info" role="status">
                <span>
                    File ACL sharing endpoints (<code>GET /api/shared-with-me</code>,{" "}
                    <code>/api/files/:id/permissions</code>,{" "}
                    <code>/api/files/:id/visibility</code>) are scheduled for the next backend
                    release. Once enabled on the gateway, shared files and permission controls will
                    activate automatically.
                </span>
            </div>

            <div className="settings-grid">
                <div className="surface-panel settings-card">
                    <h3 className="settings-card-title">Visibility levels</h3>
                    <div className="settings-kv">
                        <span className="settings-kv-label">private</span>
                        <span className="settings-kv-value">Owner &amp; Admin only</span>
                    </div>
                    <div className="settings-kv">
                        <span className="settings-kv-label">shared</span>
                        <span className="settings-kv-value">Invited viewers</span>
                    </div>
                    <div className="settings-kv">
                        <span className="settings-kv-label">public_members</span>
                        <span className="settings-kv-value">All signed-in members</span>
                    </div>
                </div>

                <div className="surface-panel settings-card">
                    <h3 className="settings-card-title">Shared items</h3>
                    <div className="drive-empty" style={{ padding: "24px 16px" }}>
                        <p className="drive-empty-title">No shared files yet</p>
                        <p className="drive-empty-desc" style={{ marginBottom: 0 }}>
                            Files granted to you will list owner, size, and direct download here.
                        </p>
                    </div>
                </div>
            </div>
        </section>
    );
}

export default SharedView;
