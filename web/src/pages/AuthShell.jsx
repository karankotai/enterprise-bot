import { Badge } from '@/components/ui/badge';

const TEAM_TAGS = ['CSK', 'MI', 'RCB', 'KKR', 'SRH', 'RR', 'DC', 'PBKS', 'GT', 'LSG'];

/**
 * Split-panel auth layout (Figures 1 & 2): dark marketing panel on the left,
 * white form panel on the right. Both Log in and Register render inside it.
 */
export default function AuthShell({ children }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <aside className="relative hidden flex-col justify-between bg-navy p-12 text-white lg:flex">
        <div className="text-lg font-semibold tracking-tight">
          <span className="text-primary">IPL</span> Live
        </div>

        <div className="space-y-4">
          <h1 className="text-4xl leading-tight font-semibold">
            Your team changes.
            <br />
            You know first.
          </h1>
          <p className="max-w-md text-sm text-white/60">
            Follow the franchises you care about, choose exactly which details
            matter, and get every update the moment it happens — even the ones
            you missed while away.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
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
