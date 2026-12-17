import { Figure } from "@/components/ui/Reveal";
import { useEffect, useState } from "react";
import { collection, doc, getDoc, getDocs, limit, query, where } from "firebase/firestore";
import { adminDb as db } from "@/firebase/adminConfig";
import { getScoreTestSettings, saveScoreTestSettings } from "@/lib/scoreTest";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/input";
import { Notice, Switch } from "@/components/staff/parts";
import { LinkButton, SettingRow, Tag } from "@/components/staff/kit";

/** The account the test is for, as the panel shows it. */
interface TestAccount {
  uid: string;
  email: string;
}

/** Finds a student account by email. Emails are stored as typed, so try the lower-case form too. */
async function findAccount(email: string): Promise<TestAccount | null> {
  for (const candidate of new Set([email, email.toLowerCase()])) {
    const snap = await getDocs(query(collection(db, "users"), where("email", "==", candidate), limit(1)));
    const found = snap.docs[0];
    if (found) return { uid: found.id, email: String(found.data().email ?? candidate) };
  }
  return null;
}

/**
 * Admin -> Settings -> Score test. Turns on a "Scores only (test)" button in
 * the writing modes for one account, to see how the site grades an essay.
 * See src/lib/scoreTest.ts for where it is stored and api/feedback.ts
 * (runScoreTest) for the marking.
 */
export function ScoreTestControl() {
  const [loading, setLoading] = useState(true);
  const [enabled, setEnabled] = useState(false);
  const [account, setAccount] = useState<TestAccount | null>(null);
  const [email, setEmail] = useState("");
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const settings = await getScoreTestSettings(db);
        setEnabled(settings.enabled);
        if (settings.uid) {
          const user = await getDoc(doc(db, "users", settings.uid));
          setAccount({ uid: settings.uid, email: user.exists() ? String(user.data().email ?? "") : "" });
        }
      } catch (e) {
        console.error(e);
        setNotice({ tone: "error", text: "Could not load the score test settings. Reload the page to try again." });
      }
      setLoading(false);
    })();
  }, []);

  const toggle = async (next: boolean) => {
    if (next && !account) {
      setNotice({ tone: "error", text: "Set the account first, then turn the test on." });
      return;
    }
    setEnabled(next);
    setNotice(null);
    try {
      await saveScoreTestSettings(db, { enabled: next });
    } catch (e) {
      console.error(e);
      setEnabled(!next);
      setNotice({ tone: "error", text: "Could not change the score test. Try again." });
    }
  };

  const saveAccount = async () => {
    const typed = email.trim();
    if (!/^[^\s@]+@[^\s@]+$/.test(typed)) {
      setNotice({ tone: "error", text: "Enter the email of the student account you test with." });
      return;
    }
    setSaving(true);
    setNotice(null);
    try {
      const found = await findAccount(typed);
      if (!found) {
        setNotice({ tone: "error", text: `No student account uses ${typed}. Sign in on the site with it once, then try again.` });
      } else {
        await saveScoreTestSettings(db, { uid: found.uid });
        setAccount(found);
        setEmail("");
        setEditing(false);
        setNotice({ tone: "success", text: `The test is now for ${found.email || typed}.` });
      }
    } catch (e) {
      console.error(e);
      setNotice({ tone: "error", text: "Could not save the account. Try again." });
    }
    setSaving(false);
  };

  const showForm = editing || (!loading && !account);

  return (
    <div>
      <SettingRow
        id="score-test-title"
        title="Score test"
        badge={<Tag tone="warning">Testing</Tag>}
        description={<>Adds a "Scores only" button for one account. Each run costs one AI marking.</>}
        meta={
          account ? (
            <>
              Account: <b className="font-medium text-[var(--text-primary)]">{account.email || "an account with no email"}</b> ·{" "}
              <LinkButton onClick={() => setEditing((v) => !v)}>{editing ? "Cancel" : "Change"}</LinkButton>
            </>
          ) : loading ? <Figure loading>{null}</Figure> : "No account set yet. Only that account sees the button."
        }
        control={
          <Switch
            checked={enabled}
            onChange={toggle}
            disabled={loading || (!enabled && !account)}
            label="Turn the score test on or off"
          />
        }
      />
      {showForm && (
        <form
          className="flex flex-wrap items-center gap-2 border-t border-[var(--ad-divider)] bg-[var(--ad-surface)] px-5 py-3"
          onSubmit={(e) => {
            e.preventDefault();
            void saveAccount();
          }}
        >
          <Input
            id="score-test-email"
            name="score-test-email"
            type="email"
            aria-label="Email of the student account you test with"
            autoComplete="off"
            spellCheck={false}
            placeholder="name@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={loading}
            className="min-w-0 max-w-[320px] flex-1"
          />
          <Button type="submit" variant="outline" loading={saving} disabled={loading || !email.trim()}>
            {account ? "Change" : "Set account"}
          </Button>
          <span className="text-xs text-[var(--ad-faint)]">The student account you test with. Only this account sees the button.</span>
        </form>
      )}
      {notice && (
        <div className="border-t border-[var(--ad-divider)] px-5 py-3">
          <Notice tone={notice.tone}>{notice.text}</Notice>
        </div>
      )}
    </div>
  );
}
