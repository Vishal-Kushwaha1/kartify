import { useEffect, useState } from "react";
import { api } from "@/utils/Axios.tsx";
import type { Order, Seller, User } from "@/types/type.ts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useNavigate } from "react-router-dom";
import { Users, Store, Clock, IndianRupee, ShoppingBag } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { LoadingPage } from "@/components/LoadingPage.tsx";

export const AdminDashboard = () => {
  const [sellers, setSellers] = useState<Seller[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [pendingSellers, setPendingSellers] = useState<Seller[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const navigate = useNavigate();

  useEffect(() => {
    const fetchDashboardData = async () => {
      try {
        setLoading(true);
        const [sellersRes, usersRes, pendingRes, ordersRes] = await Promise.all(
          [
            api.get("/admin/seller", { withCredentials: true }),
            api.get("/admin/user", { withCredentials: true }),
            api.get("/admin/pending", { withCredentials: true }),
            api.get("/admin/orders", { withCredentials: true }),
          ],
        );

        setSellers(sellersRes.data.data || []);
        setUsers(usersRes.data.data || []);
        setPendingSellers(pendingRes.data.data || []);
        setOrders(ordersRes.data.data || []);
      } catch (error) {
        console.error("Error fetching dashboard data:", error);
      } finally {
        setLoading(false);
      }
    };
    fetchDashboardData();
  }, []);

  if (loading) return <LoadingPage />;

  const activeSellers = sellers.filter((s) => s.isActive).length;
  const activeUsers = users.filter((u) => u.isActive).length;

  const totalRevenue = orders
    .filter((o) => o.status !== "cancelled" && o.status !== "returned")
    .reduce((sum, o) => sum + Number(o.totalAmount || 0), 0);

  const statusCounts = orders.reduce<Record<string, number>>((acc, o) => {
    acc[o.status] = (acc[o.status] || 0) + 1;
    return acc;
  }, {});

  return (
    <div className="space-y-8 p-8">
      <div>
        <h1 className="text-primary text-3xl font-bold tracking-tight">
          Dashboard
        </h1>
        <p className="text-muted-foreground mt-1">
          Overview of your platform's activity and metrics.
        </p>
      </div>

      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Revenue</CardTitle>
            <IndianRupee className="h-4 w-4 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              ₹{totalRevenue.toLocaleString("en-IN")}
            </div>
            <p className="text-muted-foreground mt-1 text-xs">
              Excl. cancelled & returned
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Users</CardTitle>
            <Users className="text-muted-foreground h-4 w-4" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{users.length}</div>
            <p className="text-muted-foreground mt-1 text-xs">
              {activeUsers} active users
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Sellers</CardTitle>
            <Store className="text-muted-foreground h-4 w-4" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{sellers.length}</div>
            <p className="text-muted-foreground mt-1 text-xs">
              {activeSellers} active sellers
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-primary text-sm font-medium">
              Pending Approvals
            </CardTitle>
            <Clock className="text-primary h-4 w-4" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{pendingSellers.length}</div>
            <p className="text-muted-foreground mt-1 text-xs">
              Awaiting verification
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Orders</CardTitle>
            <ShoppingBag className="text-muted-foreground h-4 w-4" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{orders.length}</div>
            <p className="text-muted-foreground mt-1 text-xs">
              Platform-wide orders
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Analytics Row */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Order Status Breakdown</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {orders.length === 0 ? (
              <p className="text-muted-foreground text-sm">No orders yet.</p>
            ) : (
              Object.entries(statusCounts).map(([status, count]) => {
                const pct = Math.round((count / orders.length) * 100);
                return (
                  <div key={status} className="space-y-1">
                    <div className="flex justify-between text-xs font-medium">
                      <span className="uppercase">
                        {status.replace("_", " ")}
                      </span>
                      <span>
                        {count} ({pct}%)
                      </span>
                    </div>
                    <div className="bg-muted h-2 w-full overflow-hidden rounded-full">
                      <div
                        className="bg-primary h-full rounded-full transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Recent Orders</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {orders.slice(0, 5).map((o) => (
              <div
                key={o.id}
                onClick={() => navigate(`/admin/orders/${o.id}`)}
                className="hover:bg-muted/50 flex cursor-pointer items-center justify-between rounded-xl border p-3 transition-colors"
              >
                <div>
                  <p className="font-mono text-xs font-semibold">
                    #{o.id.slice(0, 8).toUpperCase()}
                  </p>
                  <p className="text-muted-foreground text-xs">
                    {new Date(o.createdAt).toLocaleDateString("en-IN")}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <Badge variant="outline" className="text-[10px] uppercase">
                    {o.status.replace("_", " ")}
                  </Badge>
                  <span className="text-sm font-bold">
                    ₹{Number(o.totalAmount).toLocaleString("en-IN")}
                  </span>
                </div>
              </div>
            ))}
            {orders.length === 0 && (
              <p className="text-muted-foreground text-sm">No orders yet.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
