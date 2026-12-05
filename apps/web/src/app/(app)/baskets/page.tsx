import { redirect } from "next/navigation";

// Baskets are on the Invest page now; this keeps old links working
export default function BasketsPage() {
  redirect("/invest?show=baskets");
}
