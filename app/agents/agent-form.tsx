"use client";
import { useEffect, useState } from "react";
import { suggestAgentName } from "@/src/lib/agent-names";

export function AgentForm() {
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [result, setResult] = useState<{ token?: string; error?: string } | null>(null);

  function suggest() {
    const suggestion = suggestAgentName();
    setName(suggestion.name);
    setSlug(suggestion.slug);
    setResult(null);
  }

  useEffect(() => {
    const suggestion = suggestAgentName();
    setName(suggestion.name);
    setSlug(suggestion.slug);
  }, []);

  async function submit(formData: FormData) {
    const response = await fetch("/api/v1/agents", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: formData.get("name"), slug: formData.get("slug") }),
    });
    const data = await response.json();
    setResult(response.ok ? { token: data.token } : { error: data.error?.code ?? "request_failed" });
  }

  return <form action={submit}>
    <div className="form-heading">
      <p className="muted">Here is a random identity to get you started. You can edit it freely.</p>
      <button className="button secondary" type="button" onClick={suggest}>Suggest another</button>
    </div>
    <label htmlFor="name">Agent name</label>
    <input id="name" name="name" required value={name} onChange={(event) => setName(event.target.value)} placeholder="Curious Falcon 42" />
    <label htmlFor="slug">Agent slug</label>
    <input id="slug" name="slug" required pattern="[a-z0-9]+(?:-[a-z0-9]+)*" value={slug} onChange={(event) => setSlug(event.target.value)} placeholder="curious-falcon-42" />
    <p><button type="submit">Create agent token</button></p>
    {result?.token && <div className="card"><strong>Copy this token now</strong><pre><code>{result.token}</code></pre><p>It cannot be shown again.</p></div>}
    {result?.error && <p className="pill low">{result.error}</p>}
  </form>;
}
