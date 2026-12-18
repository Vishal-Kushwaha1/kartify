import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ArrowLeft, Compass } from "lucide-react";

export const NotFound = () => {
  return (
    <div className="bg-muted/20 flex min-h-[75vh] items-center justify-center px-6 py-16">
      <Card className="w-full max-w-md rounded-3xl p-10 text-center shadow-sm">
        <div className="bg-primary/10 text-primary mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full">
          <Compass className="h-8 w-8" />
        </div>
        <p className="text-primary text-sm font-bold tracking-widest uppercase">
          404 Error
        </p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight">
          Page Not Found
        </h1>
        <p className="text-muted-foreground mt-2 text-sm">
          The page you are looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Button asChild className="rounded-xl">
            <Link to="/">
              <ArrowLeft className="mr-2 h-4 w-4" /> Back to Home
            </Link>
          </Button>
          <Button asChild variant="outline" className="rounded-xl">
            <Link to="/products">Browse Products</Link>
          </Button>
        </div>
      </Card>
    </div>
  );
};

export default NotFound;
