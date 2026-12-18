import { useCallback, useEffect, useState } from "react";
import { api } from "@/utils/Axios";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { LoadingPage } from "@/components/LoadingPage";
import { toast } from "sonner";
import { LifeBuoy, MessageSquare, Send } from "lucide-react";

type Ticket = {
  id: string;
  subject: string;
  category: string;
  message: string;
  orderId?: string | null;
  status: "open" | "in_progress" | "resolved";
  adminReply?: string | null;
  createdAt: string;
};

const statusStyles: Record<string, string> = {
  open: "bg-yellow-100 text-yellow-800 border-yellow-200",
  in_progress: "bg-blue-100 text-blue-800 border-blue-200",
  resolved: "bg-emerald-100 text-emerald-800 border-emerald-200",
};

export const Support = () => {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState("order");
  const [orderId, setOrderId] = useState("");
  const [message, setMessage] = useState("");

  const fetchTickets = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get("/support/my", { withCredentials: true });
      setTickets(res.data?.data ?? []);
    } catch {
      toast.error("Failed to load support tickets");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTickets();
  }, [fetchTickets]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !message.trim()) {
      toast.error("Subject and message are required");
      return;
    }
    try {
      setSubmitting(true);
      await api.post(
        "/support",
        {
          subject: subject.trim(),
          category,
          orderId: orderId.trim() || undefined,
          message: message.trim(),
        },
        { withCredentials: true },
      );
      toast.success("Support ticket submitted!");
      setSubject("");
      setOrderId("");
      setMessage("");
      fetchTickets();
    } catch {
      toast.error("Failed to submit ticket");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingPage />;

  return (
    <div className="bg-muted/20 min-h-screen px-6 py-10">
      <div className="mx-auto max-w-5xl space-y-8">
        <div>
          <h1 className="flex items-center gap-2 text-3xl font-bold tracking-tight">
            <LifeBuoy className="text-primary h-7 w-7" /> Help & Support
          </h1>
          <p className="text-muted-foreground mt-1">
            Raise a support ticket and track responses from the Kartify team.
          </p>
        </div>

        <div className="grid gap-8 lg:grid-cols-[380px_1fr]">
          <Card className="h-fit rounded-2xl">
            <CardHeader>
              <CardTitle className="text-lg">Create New Ticket</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="ticket-subject">Subject</Label>
                  <Input
                    id="ticket-subject"
                    placeholder="e.g., Issue with order delivery"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label>Category</Label>
                  <Select value={category} onValueChange={setCategory}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="order">Order Issue</SelectItem>
                      <SelectItem value="payment">Payment / Refund</SelectItem>
                      <SelectItem value="product">Product Query</SelectItem>
                      <SelectItem value="account">Account / KYC</SelectItem>
                      <SelectItem value="other">Other</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="ticket-order">Order ID (Optional)</Label>
                  <Input
                    id="ticket-order"
                    placeholder="Paste order ID if applicable"
                    value={orderId}
                    onChange={(e) => setOrderId(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="ticket-message">Describe your issue</Label>
                  <Textarea
                    id="ticket-message"
                    rows={4}
                    placeholder="Explain what happened..."
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    required
                  />
                </div>

                <Button type="submit" disabled={submitting} className="w-full">
                  <Send className="mr-2 h-4 w-4" />
                  {submitting ? "Submitting..." : "Submit Ticket"}
                </Button>
              </form>
            </CardContent>
          </Card>

          <div className="space-y-4">
            <h2 className="text-lg font-semibold">
              My Tickets ({tickets.length})
            </h2>
            {tickets.length === 0 ? (
              <Card className="rounded-2xl border-dashed p-12 text-center">
                <MessageSquare className="text-muted-foreground mx-auto mb-3 h-10 w-10 opacity-50" />
                <p className="font-medium">No support tickets yet</p>
                <p className="text-muted-foreground text-sm">
                  Need help? Submit a ticket on the left.
                </p>
              </Card>
            ) : (
              tickets.map((t) => (
                <Card key={t.id} className="rounded-2xl">
                  <CardContent className="space-y-3 p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-semibold">{t.subject}</h3>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="capitalize">
                          {t.category}
                        </Badge>
                        <Badge
                          variant="outline"
                          className={statusStyles[t.status] || ""}
                        >
                          {t.status.replace("_", " ").toUpperCase()}
                        </Badge>
                      </div>
                    </div>

                    <p className="text-muted-foreground text-sm">{t.message}</p>

                    {t.orderId && (
                      <p className="text-muted-foreground font-mono text-xs">
                        Order: #{t.orderId}
                      </p>
                    )}

                    {t.adminReply && (
                      <div className="bg-primary/5 border-primary/20 rounded-xl border p-3 text-sm">
                        <p className="text-primary mb-1 text-xs font-semibold">
                          Support Team Reply:
                        </p>
                        <p>{t.adminReply}</p>
                      </div>
                    )}

                    <p className="text-muted-foreground text-xs">
                      Submitted on{" "}
                      {new Date(t.createdAt).toLocaleString("en-IN")}
                    </p>
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Support;
