import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type InfoType = "faq" | "privacy" | "terms";

const CONTENT: Record<
  InfoType,
  {
    title: string;
    subtitle: string;
    sections: Array<{ heading: string; body: string }>;
  }
> = {
  faq: {
    title: "Frequently Asked Questions",
    subtitle: "Answers to common questions about shopping and selling on Kartify.",
    sections: [
      {
        heading: "How do I track my order?",
        body: "Go to Orders from the navigation menu and click any order to view the live 5-step shipment progress timeline and tracking number.",
      },
      {
        heading: "Which payment methods are supported?",
        body: "Kartify supports Cash on Delivery (COD), Razorpay (UPI, Cards, NetBanking), and Stripe Checkout.",
      },
      {
        heading: "How can I cancel an order?",
        body: "You can cancel orders that are in Pending, Confirmed, or Processing status directly from the Order Details page.",
      },
      {
        heading: "How do I become a seller on Kartify?",
        body: "Click 'Become A Seller' in the footer or visit /apply, submit your store details and KYC documents (PAN, Aadhar, GST), and our admin team will review your request.",
      },
    ],
  },
  privacy: {
    title: "Privacy Policy",
    subtitle: "How Kartify collects, uses, and protects your personal information.",
    sections: [
      {
        heading: "Information We Collect",
        body: "We collect your account details (name, email, phone), delivery addresses, order history, and product interaction activity to provide personalized recommendations and fulfill orders.",
      },
      {
        heading: "Payments & Security",
        body: "All online payments are processed securely via Stripe and Razorpay. Kartify never stores your raw card numbers or CVV.",
      },
      {
        heading: "Contact & Data Requests",
        body: "If you have privacy questions or want to update your account information, reach out anytime via our Help & Support page.",
      },
    ],
  },
  terms: {
    title: "Terms of Service",
    subtitle: "Guidelines for using the Kartify marketplace.",
    sections: [
      {
        heading: "Account Responsibility",
        body: "Users and sellers are responsible for maintaining accurate account details and keeping their credentials secure.",
      },
      {
        heading: "Orders & Pricing",
        body: "All prices are listed in INR (₹). Applicable GST and delivery fees are shown transparently at checkout before payment.",
      },
      {
        heading: "Seller Obligations",
        body: "Verified sellers must list genuine products, maintain accurate stock counts, and fulfill confirmed orders promptly.",
      },
    ],
  },
};

export const InfoPage = ({ type }: { type: InfoType }) => {
  const data = CONTENT[type];
  return (
    <div className="bg-muted/20 min-h-screen px-6 py-12">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="space-y-1">
          <h1 className="text-3xl font-bold tracking-tight">{data.title}</h1>
          <p className="text-muted-foreground">{data.subtitle}</p>
        </div>

        <div className="space-y-4">
          {data.sections.map((sec) => (
            <Card key={sec.heading} className="rounded-2xl">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">{sec.heading}</CardTitle>
              </CardHeader>
              <CardContent className="text-muted-foreground text-sm leading-relaxed">
                {sec.body}
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
};

export default InfoPage;
