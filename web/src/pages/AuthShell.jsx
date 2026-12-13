import { Badge } from '@/components/ui/badge';

const TEAM_TAGS = ['CSK', 'MI', 'RCB', 'KKR', 'SRH', 'RR', 'DC', 'PBKS', 'GT', 'LSG'];

/**
 * Split-panel auth layout (Figures 1 & 2): photo panel on the left, white form
 * panel on the right. Both Log in and Register render inside it.
 */
export default function AuthShell({ children }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <aside className="relative hidden flex-col justify-between bg-navy p-12 text-white lg:flex">
        <div
          aria-hidden
          className="absolute inset-0 bg-cover bg-center"
          style={{ backgroundImage: "url('/auth-bg.jpg')", filter: 'brightness(0.45)' }}
        />
        <div
          aria-hidden
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(to bottom, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0.1) 45%, rgba(0,0,0,0.7) 100%)',
          }}
        />

        <div className="relative text-lg font-semibold tracking-tight">
          <span className="text-primary">IPL</span> Live
        </div>

        <div className="relative space-y-4">
          <h1 className="text-4xl leading-tight font-semibold drop-shadow-[0_2px_12px_rgba(0,0,0,0.85)]">
            You want IPL updates?
          </h1>
          <p className="max-w-md text-sm text-white/80 drop-shadow-[0_1px_8px_rgba(0,0,0,0.9)]">
            We got you.
          </p>
        </div>

        <div className="relative flex flex-wrap gap-2">
          {TEAM_TAGS.map((short) => (
            <Badge
              key={short}
              variant="outline"
              className="border-white/15 bg-white/5 text-white/70"
            >
              {short}
            </Badge>
          ))}
        </div>
      </aside>

      <main className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-sm">{children}</div>
      </main>
    </div>
  );
}
