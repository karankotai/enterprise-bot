const TEAM_TAGS = ['CSK', 'MI', 'RCB', 'KKR', 'SRH', 'RR', 'DC', 'PBKS', 'GT', 'LSG'];

/**
 * Split-panel auth layout (Figures 1 & 2): dark marketing panel on the left,
 * white form panel on the right. Both Log in and Register render inside it.
 */
export default function AuthShell({ children }) {
  return (
    <div className="auth">
      <aside className="auth-brand">
        <div className="auth-logo">
          <b>IPL</b> Live
        </div>

        <div className="auth-hero">
          <h1>
            Your team changes.
            <br />
            You know first.
          </h1>
          <p>
            Follow the franchises you care about, choose exactly which details
            matter, and get every update the moment it happens — even the ones
            you missed while away.
          </p>
        </div>

        <div className="auth-tags">
          {TEAM_TAGS.map((short) => (
            <span className="tag" key={short}>
              {short}
            </span>
          ))}
        </div>
      </aside>

      <main className="auth-panel">
        <div className="auth-form">{children}</div>
      </main>
    </div>
  );
}
