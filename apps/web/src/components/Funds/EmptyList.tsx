import { Card } from "@/components/ui/card";
import {
  Table,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

type EmptyListProps = {
  columns: string[];
  title: string;
  description: string;
};

// The list as it will look, with nothing in it: nothing can be deployed from the app yet
export function EmptyList({ columns, title, description }: EmptyListProps) {
  return (
    <Card className="overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow>
            {columns.map(column => (
              <TableHead key={column}>{column}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <tbody>
          <TableRow>
            <TableCell colSpan={columns.length} className="py-14 text-center">
              <p className="text-base font-medium">{title}</p>
              <p className="text-ink-400 mt-1 whitespace-normal">
                {description}
              </p>
            </TableCell>
          </TableRow>
        </tbody>
      </Table>
    </Card>
  );
}
