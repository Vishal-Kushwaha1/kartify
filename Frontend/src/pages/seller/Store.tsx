import { useCallback, useEffect, useState } from "react";
import { api } from "@/utils/Axios";
import { LoadingPage } from "@/components/LoadingPage";
import type { Seller } from "@/types/type";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";

import {
  MapPin,
  Package,
  CalendarDays,
  Store as StoreIcon,
  Pencil,
} from "lucide-react";

const Store = () => {
  const [seller, setSeller] = useState<Seller | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [storeName, setStoreName] = useState("");
  const [storeLocation, setStoreLocation] = useState("");
  const [storeDescription, setStoreDescription] = useState("");

  const fetchSeller = useCallback(async () => {
    try {
      setLoading(true);

      const response = await api.get("/user/store", {
        withCredentials: true,
      });

      setSeller(response.data.data || response.data);
    } catch (error) {
      console.error("Error fetching seller:", error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSeller();
  }, [fetchSeller]);

  if (loading) return <LoadingPage />;

  if (!seller) {
    return (
      <div className="bg-background text-foreground flex min-h-screen items-center justify-center">
        Seller not found
      </div>
    );
  }

  const startEdit = () => {
    setStoreName(seller.storeName || "");
    setStoreLocation(seller.storeLocation || "");
    setStoreDescription(seller.storeDescription || "");
    setEditing(true);
  };

  const handleSaveStore = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      const res = await api.patch(
        "/user/store",
        { storeName, storeLocation, storeDescription },
        { withCredentials: true },
      );
      setSeller(res.data?.data ?? seller);
      toast.success("Store details updated");
      setEditing(false);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message || "Failed to update store";
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-background min-h-screen">
      <div className="mx-auto max-w-7xl p-4 md:p-8">
        {/* Banner */}
        <div className="relative mb-24">
          <div className="bg-card h-87.5 overflow-hidden rounded-3xl border shadow-lg">
            {seller.shopImage ? (
              <img
                src={seller.shopImage}
                alt={seller.storeName}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="from-primary/20 to-primary/5 flex h-full w-full items-center justify-center bg-linear-to-r">
                <Package className="text-muted-foreground h-20 w-20" />
              </div>
            )}
          </div>

          {/* Store Info */}
          <Card className="absolute -bottom-16 left-1/2 w-[95%] -translate-x-1/2 shadow-xl">
            <CardContent className="p-6 md:p-8">
              <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <StoreIcon className="text-primary h-8 w-8" />

                    <h1 className="text-foreground text-3xl font-bold md:text-4xl">
                      {seller.storeName}
                    </h1>
                  </div>

                  <div className="text-muted-foreground flex items-center gap-2">
                    <MapPin className="h-4 w-4" />
                    <span>
                      {seller.storeLocation || "Location not provided"}
                    </span>
                  </div>

                  <p className="text-muted-foreground max-w-3xl text-sm leading-7">
                    {seller.storeDescription ||
                      "No store description available."}
                  </p>
                </div>

                <div className="flex flex-wrap gap-3">
                  <Badge
                    className={
                      seller.isActive
                        ? "bg-green-600 hover:bg-green-700"
                        : "bg-red-600 hover:bg-red-700"
                    }
                  >
                    {seller.isActive ? "Active" : "Inactive"}
                  </Badge>

                  <Badge variant={seller.isVerified ? "default" : "secondary"}>
                    {seller.isVerified ? "Verified" : "Verification Pending"}
                  </Badge>

                  <Button size="sm" variant="outline" onClick={startEdit}>
                    <Pencil className="mr-1.5 h-3.5 w-3.5" /> Edit Store
                  </Button>
                </div>
              </div>

              {editing && (
                <form
                  onSubmit={handleSaveStore}
                  className="bg-muted/30 mt-6 space-y-4 rounded-2xl border p-4"
                >
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <label className="text-muted-foreground text-xs font-medium">
                        Store Name
                      </label>
                      <Input
                        value={storeName}
                        onChange={(e) => setStoreName(e.target.value)}
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-muted-foreground text-xs font-medium">
                        Store Location
                      </label>
                      <Input
                        value={storeLocation}
                        onChange={(e) => setStoreLocation(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-muted-foreground text-xs font-medium">
                      Store Description
                    </label>
                    <Textarea
                      rows={3}
                      value={storeDescription}
                      onChange={(e) => setStoreDescription(e.target.value)}
                    />
                  </div>
                  <div className="flex gap-2">
                    <Button type="submit" size="sm" disabled={saving}>
                      {saving ? "Saving..." : "Save Changes"}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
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
        </div>

        {/* Main Grid */}
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Left Section */}
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Store Details</CardTitle>
                <CardDescription>
                  General information about your store
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-5">
                <div>
                  <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
                    Store ID
                  </p>

                  <div className="bg-muted mt-2 rounded-md p-3 font-mono text-sm">
                    {seller.id}
                  </div>
                </div>

                <Separator />

                <div>
                  <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
                    Owner ID
                  </p>

                  <div className="bg-muted mt-2 rounded-md p-3 font-mono text-sm">
                    {seller.userId}
                  </div>
                </div>

                <Separator />

                <div>
                  <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
                    Member Since
                  </p>

                  <div className="mt-3 flex items-center gap-2 text-sm">
                    <CalendarDays className="h-4 w-4" />

                    {new Date(seller.createdAt).toLocaleDateString("en-US", {
                      year: "numeric",
                      month: "long",
                      day: "numeric",
                    })}
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Right Section */}
          <div className="space-y-6 lg:col-span-2">
            <Card>
              <CardHeader>
                <CardTitle>Business Verification</CardTitle>

                <CardDescription>
                  Government identification and tax details
                </CardDescription>
              </CardHeader>

              <CardContent>
                <div className="grid gap-4 md:grid-cols-3">
                  {/* PAN */}
                  <Card className="border-orange-500/20 bg-orange-500/5">
                    <CardContent className="p-5">
                      <div className="mb-3 flex items-center gap-3">
                        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-orange-500 text-sm font-bold text-white">
                          P
                        </div>

                        <span className="text-muted-foreground text-xs font-medium uppercase">
                          PAN Number
                        </span>
                      </div>

                      <p className="font-mono text-lg font-bold break-all">
                        {seller.panNumber}
                      </p>
                    </CardContent>
                  </Card>

                  {/* Aadhaar */}
                  <Card className="border-green-500/20 bg-green-500/5">
                    <CardContent className="p-5">
                      <div className="mb-3 flex items-center gap-3">
                        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-green-500 text-sm font-bold text-white">
                          A
                        </div>

                        <span className="text-muted-foreground text-xs font-medium uppercase">
                          Aadhaar Number
                        </span>
                      </div>

                      <p className="font-mono text-lg font-bold break-all">
                        {seller.aadharNumber}
                      </p>
                    </CardContent>
                  </Card>

                  {/* GST */}
                  <Card className="border-blue-500/20 bg-blue-500/5">
                    <CardContent className="p-5">
                      <div className="mb-3 flex items-center gap-3">
                        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-500 text-sm font-bold text-white">
                          G
                        </div>

                        <span className="text-muted-foreground text-xs font-medium uppercase">
                          GST Number
                        </span>
                      </div>

                      <p className="mb-4 font-mono text-lg font-bold break-all">
                        {seller.gstNumber}
                      </p>

                      {seller.gstCertificate ? (
                        <a
                          href={seller.gstCertificate}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="bg-primary text-primary-foreground inline-flex items-center rounded-md px-4 py-2 text-sm font-medium transition hover:opacity-90"
                        >
                          View Certificate
                        </a>
                      ) : (
                        <p className="text-muted-foreground text-sm">
                          No certificate uploaded
                        </p>
                      )}
                    </CardContent>
                  </Card>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Store;
