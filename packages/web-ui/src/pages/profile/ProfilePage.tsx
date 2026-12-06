import { Alert, AlertDescription, AlertTitle } from "@fishaudio/design/alert";
import { Button } from "@fishaudio/design/button";

import { errorMessage } from "../../lib/format";
import { useProfile } from "../../lib/queries";
import { ProfileEditor } from "./ProfileEditor";
import { ProfileSkeleton } from "./ProfileSkeleton";
import { VaultPage } from "./VaultPage";

export function ProfilePage() {
  const profile = useProfile();

  if (profile.data) return <ProfileEditor profile={profile.data} />;

  return (
    <VaultPage>
      {profile.isError ? (
        <Alert variant="error" icon>
          {/* An alert title is not a page section, so it stays out of the heading outline. */}
          <AlertTitle role="presentation">Your profile did not load</AlertTitle>
          <AlertDescription className="gap-2">
            <p>
              {errorMessage(profile.error, "The server did not answer.")} Nothing was changed. Try
              again in a moment.
            </p>
            <Button
              variant="outline"
              size="32"
              loading={profile.isFetching}
              onClick={() => void profile.refetch()}
            >
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      ) : (
        <ProfileSkeleton />
      )}
    </VaultPage>
  );
}
