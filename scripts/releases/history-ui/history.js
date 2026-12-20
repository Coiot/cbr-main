const form = document.querySelector("#ask");
const question = document.querySelector("#question");
const boundary = document.querySelector("#boundary");
const result = document.querySelector("#result");
const title = document.querySelector("#answer-title");
const status = document.querySelector("#status");
const sources = document.querySelector("#sources");
const submit = document.querySelector("#submit");

let pending;
const cutoff = () => Number(new FormData(form).get("episode"));

function clearAnswer() {
  sources.replaceChildren();
  title.hidden = true;
  status.textContent = "";
  result.hidden = true;
  result.setAttribute("aria-busy", "false");
}

function renderQuote(source) {
  const card = document.createElement("article");
  const quote = document.createElement("blockquote");
  quote.textContent = source.quote;
  const link = document.createElement("a");
  link.textContent = `Episode ${source.episode} · Scene ${source.scene}${source.title ? " · " + source.title : ""}`;
  link.href = source.href;
  link.target = "_blank";
  link.rel = "noopener";
  card.append(quote, link);
  return card;
}

form.addEventListener("change", (event) => {
  if (event.target.name !== "episode") return;
  pending?.abort();
  pending = undefined;
  submit.disabled = false;
  boundary.textContent = `Searching through Episode ${cutoff()}, inclusive.`;
  clearAnswer();
});

document.querySelectorAll(".example").forEach((button) => {
  button.addEventListener("click", () => {
    question.value = button.textContent;
    question.focus();
  });
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!question.value.trim()) {
    question.focus();
    return;
  }
  pending?.abort();
  const request = new AbortController();
  pending = request;
  const through = cutoff();
  clearAnswer();
  result.hidden = false;
  result.setAttribute("aria-busy", "true");
  status.textContent = "Searching the archive…";
  submit.disabled = true;
  try {
    const response = await fetch("/api/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: question.value, through_episode: through }),
      signal: request.signal,
    });
    const data = await response.json();
    if (pending !== request || cutoff() !== through) return;
    if (!response.ok) throw new Error(data.error);
    if (data.through_episode !== through) throw new Error("The archive returned the wrong episode range. Try again.");
    const allowed = data.sources.filter((source) =>
      Number.isInteger(source.episode) && source.episode >= 40 && source.episode <= through &&
      Number.isInteger(source.scene) && source.scene > 0 &&
      source.href === `https://civbattleroyale.tv/albums/s5/Episode${source.episode}/#scene-${source.scene}`
    );
    status.textContent = allowed.length ? "" : `The archive has no supported answer through Episode ${through}.`;
    title.hidden = allowed.length === 0;
    sources.replaceChildren(...allowed.map(renderQuote));
  } catch (error) {
    if (pending === request) status.textContent = error.message || "The archive is unavailable.";
  } finally {
    if (pending === request) {
      pending = undefined;
      result.setAttribute("aria-busy", "false");
      submit.disabled = false;
    }
  }
});
