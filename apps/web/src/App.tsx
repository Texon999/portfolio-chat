import { useState } from "react";
import { ChatPanel } from "./components/ChatPanel";
import { HowItWorksModal } from "./components/HowItWorksModal";
import { PortfolioHeader } from "./components/PortfolioHeader";
import { SuggestedChips } from "./components/SuggestedChips";
import { usePortfolioChat } from "./hooks/usePortfolioChat";

export function App() {
  const [howItWorksOpen, setHowItWorksOpen] = useState(false);
  const {
    language,
    setLanguage,
    profile,
    chips,
    messages,
    isSending,
    error,
    cooldownSeconds,
    askChip,
    sendMessage,
    sendFeedback,
  } = usePortfolioChat("es");

  return (
    <div className="min-h-screen bg-slate-100">
      <PortfolioHeader
        profile={profile}
        language={language}
        onLanguageChange={setLanguage}
        onOpenHowItWorks={() => setHowItWorksOpen(true)}
      />

      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <SuggestedChips
          chips={chips}
          language={language}
          disabled={isSending}
          onSelect={askChip}
        />
        <ChatPanel
          messages={messages}
          language={language}
          isSending={isSending}
          error={error}
          cooldownSeconds={cooldownSeconds}
          onSend={sendMessage}
          onFeedback={sendFeedback}
        />
      </main>

      <HowItWorksModal
        open={howItWorksOpen}
        language={language}
        repositoryUrl={profile?.links.repository}
        onClose={() => setHowItWorksOpen(false)}
      />
    </div>
  );
}

export default App;
