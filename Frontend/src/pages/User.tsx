import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  Mail,
  User as UserIcon,
  ShieldCheck,
  Phone,
  Calendar,
  Clock,
  CheckCircle2,
  XCircle,
  Briefcase,
  IdCard,
  MapPin,
  Pencil,
  Trash2,
  Check,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useGetUserQuery, userApi } from "@/redux/user/userApi";
import {
  useDeleteAddressMutation,
  useGetAddressQuery,
  useSetDefaultAddressMutation,
} from "@/redux/address/addressApi";
import { useDispatch } from "react-redux";
import { api } from "@/utils/Axios";
import { toast } from "sonner";

export const User = () => {
  const { data: user, isLoading } = useGetUserQuery();
  const { data: addresses = [] } = useGetAddressQuery(undefined, {
    skip: !user,
  });
  const [deleteAddress] = useDeleteAddressMutation();
  const [setDefaultAddress] = useSetDefaultAddressMutation();
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [saving, setSaving] = useState(false);

  const startEdit = () => {
    if (!user) return;
    setEditName(user.name || "");
    setEditPhone(user.phone || "");
    setEditing(true);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      await api.patch(
        "/user/profile",
        { name: editName, phone: editPhone },
        { withCredentials: true },
      );
      dispatch(userApi.util.invalidateTags(["User"]));
      toast.success("Profile updated");
      setEditing(false);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message || "Failed to update profile";
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleSetDefaultAddress = async (id: string) => {
    try {
      await setDefaultAddress(id).unwrap();
      toast.success("Default address updated");
    } catch {
      toast.error("Failed to update default address");
    }
  };

  const handleDeleteAddress = async (id: string) => {
    try {
      await deleteAddress(id).unwrap();
      toast.success("Address deleted");
    } catch {
      toast.error("Failed to delete address (it may be used in an order)");
    }
  };

  if (isLoading) {
    return (
      <div className="bg-muted/40 flex min-h-screen items-center justify-center">
        <div className="border-primary h-12 w-12 animate-spin rounded-full border-4 border-t-transparent" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="bg-muted/40 flex min-h-screen items-center justify-center">
        <div className="space-y-4 text-center">
          <div className="bg-muted mx-auto flex h-16 w-16 items-center justify-center rounded-full">
            <UserIcon className="text-muted-foreground h-8 w-8" />
          </div>
          <p className="text-muted-foreground font-medium">
            No active session found. Please log in.
          </p>
        </div>
      </div>
    );
  }

  const formatDate = (dateString?: string | Date) => {
    if (!dateString) return "N/A";
    return new Date(dateString).toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  };

  const getRoleColor = (role: string) => {
    switch (role?.toLowerCase()) {
      case "admin":
        return "bg-red-500 hover:bg-red-600";
      case "seller":
        return "bg-blue-500 hover:bg-blue-600";
      default:
        return "bg-emerald-500 hover:bg-emerald-600";
    }
  };

  return (
    <div className="bg-muted/20 min-h-screen px-4 py-12 sm:px-6">
      <div className="mx-auto max-w-4xl space-y-8">
        {/* Profile Header Card */}
        <Card className="border-border/50 bg-background/60 overflow-hidden shadow-lg backdrop-blur-xl">
          {/* Banner */}
          <div className="from-primary/80 via-primary to-primary/60 relative h-32 w-full overflow-hidden bg-linear-to-r sm:h-48">
            <div className="absolute -top-10 -right-10 h-44 w-44 rounded-full bg-white/15 blur-2xl" />
            <div className="absolute -bottom-10 left-10 h-36 w-36 rounded-full bg-white/10 blur-2xl" />
          </div>

          <CardContent className="relative px-6 pb-8 sm:px-10">
            <div className="-mt-16 mb-6 flex flex-col items-center gap-6 sm:-mt-20 sm:flex-row sm:items-end">
              <Avatar className="border-background h-32 w-32 border-4 shadow-xl">
                <AvatarImage
                  src={user.image || "/default.png"}
                  alt={user.name}
                  className="object-cover"
                />
                <AvatarFallback className="bg-muted text-muted-foreground text-4xl font-bold">
                  {user.name?.charAt(0).toUpperCase()}
                </AvatarFallback>
              </Avatar>

              <div className="flex-1 space-y-1.5 pb-2 text-center sm:text-left">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <h1 className="text-foreground text-3xl font-bold tracking-tight">
                    {user.name}
                  </h1>
                  <Badge
                    className={`px-3 py-1 text-xs font-semibold tracking-wider text-white uppercase ${getRoleColor(user.role)}`}
                  >
                    {user.role}
                  </Badge>
                </div>
                <div className="text-muted-foreground flex items-center justify-center gap-2 text-sm font-medium sm:justify-start">
                  <Mail className="h-4 w-4" />
                  {user.email}
                  {user.emailVerified ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                  ) : (
                    <XCircle className="text-destructive h-4 w-4" />
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={startEdit}>
                  <Pencil className="mr-2 h-4 w-4" />
                  Edit Profile
                </Button>
                <Button onClick={() => navigate("/add-address")}>
                  Add Address
                </Button>
              </div>
            </div>

            {editing && (
              <form
                onSubmit={handleSaveProfile}
                className="bg-muted/30 mt-6 grid gap-4 rounded-2xl border p-4 sm:grid-cols-3 sm:items-end"
              >
                <div className="space-y-1.5">
                  <label className="text-muted-foreground text-xs font-medium">
                    Full Name
                  </label>
                  <Input
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-muted-foreground text-xs font-medium">
                    Phone Number (10 digits)
                  </label>
                  <Input
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    placeholder="9876543210"
                  />
                </div>
                <div className="flex gap-2">
                  <Button type="submit" disabled={saving}>
                    {saving ? "Saving..." : "Save"}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setEditing(false)}
                  >
                    Cancel
                  </Button>
                </div>
              </form>
            )}
          </CardContent>
        </Card>

        {/* Details Grid */}
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {/* Account Information */}
          <Card className="border-border/50 bg-background/50 shadow-md backdrop-blur-sm">
            <CardContent className="p-6">
              <h3 className="mb-6 flex items-center gap-2 text-lg font-semibold">
                <IdCard className="text-primary h-5 w-5" />
                Account Information
              </h3>

              <div className="space-y-5">
                <div className="hover:bg-muted/50 flex items-start gap-4 rounded-xl p-3 transition-colors">
                  <div className="bg-primary/10 text-primary rounded-lg p-2">
                    <UserIcon className="h-5 w-5" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-muted-foreground text-xs font-medium tracking-wider uppercase">
                      User ID
                    </p>
                    <p className="text-foreground font-mono text-sm break-all">
                      {user.id}
                    </p>
                  </div>
                </div>

                <div className="hover:bg-muted/50 flex items-start gap-4 rounded-xl p-3 transition-colors">
                  <div className="bg-primary/10 text-primary rounded-lg p-2">
                    <Phone className="h-5 w-5" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-muted-foreground text-xs font-medium tracking-wider uppercase">
                      Phone Number
                    </p>
                    <p className="text-foreground text-sm font-medium">
                      {user.phone ? (
                        user.phone
                      ) : (
                        <span className="text-muted-foreground italic">
                          Not provided
                        </span>
                      )}
                    </p>
                  </div>
                </div>

                <div className="hover:bg-muted/50 flex items-start gap-4 rounded-xl p-3 transition-colors">
                  <div className="bg-primary/10 text-primary rounded-lg p-2">
                    <Briefcase className="h-5 w-5" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-muted-foreground text-xs font-medium tracking-wider uppercase">
                      Account Role
                    </p>
                    <p className="text-foreground text-sm font-medium capitalize">
                      {user.role}
                    </p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* System Details */}
          <Card className="border-border/50 bg-background/50 shadow-md backdrop-blur-sm">
            <CardContent className="p-6">
              <h3 className="mb-6 flex items-center gap-2 text-lg font-semibold">
                <ShieldCheck className="text-primary h-5 w-5" />
                System Details
              </h3>

              <div className="space-y-5">
                <div className="hover:bg-muted/50 flex items-start gap-4 rounded-xl p-3 transition-colors">
                  <div className="bg-primary/10 text-primary rounded-lg p-2">
                    <ShieldCheck className="h-5 w-5" />
                  </div>
                  <div className="flex flex-1 items-center justify-between">
                    <div className="space-y-1">
                      <p className="text-muted-foreground text-xs font-medium tracking-wider uppercase">
                        Status
                      </p>
                      <p className="text-foreground text-sm font-medium">
                        Account Active
                      </p>
                    </div>
                    <Badge
                      variant={user.isActive ? "default" : "destructive"}
                      className="shadow-sm"
                    >
                      {user.isActive ? "Active" : "Inactive"}
                    </Badge>
                  </div>
                </div>

                <div className="hover:bg-muted/50 flex items-start gap-4 rounded-xl p-3 transition-colors">
                  <div className="bg-primary/10 text-primary rounded-lg p-2">
                    <Calendar className="h-5 w-5" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-muted-foreground text-xs font-medium tracking-wider uppercase">
                      Member Since
                    </p>
                    <p className="text-foreground text-sm font-medium">
                      {formatDate(user.createdAt)}
                    </p>
                  </div>
                </div>

                <div className="hover:bg-muted/50 flex items-start gap-4 rounded-xl p-3 transition-colors">
                  <div className="bg-primary/10 text-primary rounded-lg p-2">
                    <Clock className="h-5 w-5" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-muted-foreground text-xs font-medium tracking-wider uppercase">
                      Last Updated
                    </p>
                    <p className="text-foreground text-sm font-medium">
                      {formatDate(user.updatedAt)}
                    </p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Saved Addresses */}
        <Card className="border-border/50 bg-background/50 shadow-md backdrop-blur-sm">
          <CardContent className="p-6">
            <div className="mb-6 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-lg font-semibold">
                <MapPin className="text-primary h-5 w-5" />
                Saved Addresses ({addresses.length})
              </h3>
              <Button
                size="sm"
                variant="outline"
                onClick={() => navigate("/add-address")}
              >
                + Add New
              </Button>
            </div>

            {addresses.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                No saved addresses yet. Add one for faster checkout.
              </p>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {addresses.map((addr) => (
                  <div
                    key={addr.id}
                    className="bg-background flex flex-col justify-between gap-3 rounded-xl border p-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <p className="font-semibold">{addr.name}</p>
                        {addr.isDefault && (
                          <Badge variant="secondary" className="text-[10px]">
                            Default
                          </Badge>
                        )}
                      </div>
                      <p className="text-muted-foreground text-xs">
                        {addr.recipientName} • {addr.phone}
                      </p>
                      <p className="text-muted-foreground text-xs leading-relaxed">
                        {addr.address}, {addr.city}, {addr.state}{" "}
                        {addr.postalCode}, {addr.country}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 pt-2">
                      {!addr.isDefault && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleSetDefaultAddress(addr.id)}
                        >
                          <Check className="mr-1 h-3.5 w-3.5" /> Set Default
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-destructive hover:bg-destructive/10 ml-auto"
                        onClick={() => handleDeleteAddress(addr.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default User;
