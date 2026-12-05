import { redirect } from "next/navigation";

// Funds and ETFs are on the Invest page now; this keeps old links working
export default function FundsPage() {
  redirect("/invest");
}
