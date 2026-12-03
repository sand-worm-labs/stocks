import { Card } from "@/components/ui/card";
import { IconTile } from "@/components/ui/icon-tile";
import type { Kind } from "@/constants/funds";

export function KindCards({ kinds }: { kinds: Kind[] }) {
  return (
    <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {kinds.map(({ name, description, icon }) => (
        <li key={name}>
          <Card className="flex h-full items-start gap-3.5 p-5">
            <IconTile icon={icon} />
            <div className="flex flex-col gap-1">
              <h2 className="text-base font-medium">{name}</h2>
              <p className="text-ink-400 text-sm leading-6">{description}</p>
            </div>
          </Card>
        </li>
      ))}
    </ul>
  );
}
