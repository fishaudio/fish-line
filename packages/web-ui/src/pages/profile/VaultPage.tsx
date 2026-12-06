import { Alert, AlertDescription, AlertTitle } from "@fishaudio/design/alert";
import { LockKeyhole } from "lucide-react";
import type { ReactNode } from "react";

import { Page } from "../../components/page";

/** The frame every state of the screen shares: heading, the sharing notice, then the content. */
export function VaultPage({ footer, children }: { footer?: ReactNode; children: ReactNode }) {
  return (
    <Page
      title="Profile vault"
      // The second sentence is kept whole, so the description never ends on a single stray word.
      description={
        <>
          Details your agent can use to act for you on calls.{" "}
          <span className="sm:whitespace-nowrap">Stored encrypted on your server.</span>
        </>
      }
      footer={footer}
    >
      <Alert
        role="note"
        icon={<LockKeyhole />}
        classNames={{ icon: "text-semantic-v2-text-subtitle" }}
      >
        {/* The title of a note, not a section of the page: kept out of the heading outline. */}
        <AlertTitle role="presentation">Shared only when needed</AlertTitle>
        <AlertDescription>
          Your agent gives out a detail only when the other side asks for it to confirm who you
          are, and only on calls where Share my profile is on.
        </AlertDescription>
      </Alert>
      {children}
    </Page>
  );
}
