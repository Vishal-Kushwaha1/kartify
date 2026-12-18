import { useCallback, useEffect, useState } from "react";
import { api } from "@/utils/Axios";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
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
import { LifeBuoy, Send } from "lucide-react";

type AdminTicketRow = {
  ticket: {
    id: string;
    role: string;
    subject: string;
    category: string;
    message: string;
    orderId?: string | null;
    status: "open" | "in_progress" | "resolved";
    adminReply?: string | null;
    createdAt: string;
  };
  user: {
    id: string;
    name: string;
    email: string;
    role: string;
  } | null;
};

export const AdminSupport = () => {
  const [rows, setRows] = useState<AdminTicketRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [replies, setReplies] = useState<Record<string, string>>({});
  const [statuses, setStatuses] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);

  const fetchTickets = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get("/support/admin", { withCredentials: true });
      const data: AdminTicketRow[] = res.data?.data ?? [];
      setRows(data);

      const initialReplies: Record<string, string> = {};
      const initialStatuses: Record<string, string> = {};
      for (const row of data) {
        initialReplies[row.ticket.id] = row.ticket.adminReply || "";
        initialStatuses[row.ticket.id] = row.ticket.status;
      }
      setReplies(initialReplies);
      setStatuses(initialStatuses);
    } catch {
      toast.error("Failed to fetch support tickets");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTickets();
  }, [fetchTickets]);

  const handleSave = async (ticketId: string) => {
    try {
      setSavingId(ticketId);
      await api.patch(
        `/support/admin/${ticketId}`,
        {
          status: statuses[ticketId],
          adminReply: replies[ticketId],
        },
        { withCredentials: true },
      );
      toast.success("Ticket updated");
      fetchTickets();
    } catch {
      toast.error("Failed to update ticket");
    } finally {
      setSavingId(null);
    }
  };

  if (loading) return <LoadingPage />;

  const filtered =
    filterStatus === "all"
      ? rows
      : rows.filter((r) => r.ticket.status === filterStatus);

  return (
    <div className="space-y-8 p-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-primary flex items-center gap-2 text-3xl font-bold tracking-tight">
            <LifeBuoy className="h-7 w-7" /> Support Tickets
          </h1>
          <p className="text-muted-foreground mt-1">
            Respond to buyer and seller support requests.
          </p>
        </div>

        <Select value={filterStatus} onValueChange={setFilterStatus}>
          <SelectTrigger className="w-44">
            <SelectValue placeholder="Filter status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Tickets</SelectItem>
            <SelectItem value="open">Open</SelectItem>
            <SelectItem value="in_progress">In Progress</SelectItem>
            <SelectItem value="resolved">Resolved</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-4">
        {filtered.length === 0 ? (
          <Card className="rounded-2xl border-dashed p-12 text-center">
            <p className="text-muted-foreground">No tickets found.</p>
          </Card>
        ) : (
          filtered.map(({ ticket, user }) => (
            <Card key={ticket.id} className="rounded-2xl">
              <CardContent className="space-y-4 p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-lg font-semibold">
                        {ticket.subject}
                      </h3>
                      <Badge variant="outline" className="uppercase">
                        {ticket.role}
                      </Badge>
                      <Badge variant="secondary" className="capitalize">
                        {ticket.category}
                      </Badge>
                    </div>
                    <p className="text-muted-foreground mt-1 text-xs">
                      From: {user?.name || "Unknown"} ({user?.email || "—"}) •{" "}
                      {new Date(ticket.createdAt).toLocaleString("en-IN")}
                    </p>
                  </div>

                  <Select
                    value={statuses[ticket.id] || ticket.status}
                    onValueChange={(val) =>
                      setStatuses((prev) => ({ ...prev, [ticket.id]: val }))
                    }
                  >
                    <SelectTrigger className="w-36">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="open">Open</SelectItem>
                      <SelectItem value="in_progress">In Progress</SelectItem>
                      <SelectItem value="resolved">Resolved</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <p className="bg-muted/40 rounded-xl p-3 text-sm">
                  {ticket.message}
                </p>

                {ticket.orderId && (
                  <p className="text-muted-foreground font-mono text-xs">
                    Order ID: {ticket.orderId}
                  </p>
                )}

                <div className="space-y-2">
                  <Textarea
                    rows={2}
                    placeholder="Write admin reply..."
                    value={replies[ticket.id] ?? ""}
                    onChange={(e) =>
                      setReplies((prev) => ({
                        ...prev,
                        [ticket.id]: e.target.value,
                      }))
                    }
                  />
                  <div className="flex justify-end">
                    <Button
                      size="sm"
                      disabled={savingId === ticket.id}
                      onClick={() => handleSave(ticket.id)}
                    >
                      <Send className="mr-2 h-3.5 w-3.5" />
                      {savingId === ticket.id ? "Saving..." : "Save Reply"}
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
};

export default AdminSupport;
