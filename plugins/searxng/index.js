/**
 * OpenClaw SearXNG Plugin
 *
 * Registers a `searxng_search` tool backed by a local SearXNG instance.
 * Zero external dependencies — uses Node.js built-in fetch (Node 18+).
 *
 * Modeled after the memory-lancedb bundled plugin pattern.
 */

const searxngPlugin = {
  id: "searxng",
  name: "SearXNG Web Search",
  description: "Privacy-respecting web search via self-hosted SearXNG",

  register(api) {
    const config = {
      baseUrl: api.config?.baseUrl || "http://localhost:8080",
      maxResults: api.config?.maxResults || 10,
      timeoutMs: api.config?.timeoutMs || 15000,
    };

    api.logger.info(
      `[searxng] plugin registered (endpoint: ${config.baseUrl})`
    );

    // ========================================================================
    // searxng_search tool — SearXNG-backed web search

    api.registerTool(
      {
        name: "searxng_search",
        label: "SearXNG Web Search",
        description:
          "Search the web using a self-hosted SearXNG metasearch engine. " +
          "Aggregates results from multiple search engines (Brave, Startpage, " +
          "DuckDuckGo, Wikipedia, etc.) without API keys.",
        parameters: {
          type: "object",
          properties: {
            query: {
              type: "string",
              description: "The search query",
            },
            count: {
              type: "number",
              description: "Number of results to return (1-50, default: 10)",
            },
            category: {
              type: "string",
              description:
                'Search category: "general", "images", "news", "videos", "music", "files", "it", "science"',
              enum: [
                "general",
                "images",
                "news",
                "videos",
                "music",
                "files",
                "it",
                "science",
              ],
            },
            language: {
              type: "string",
              description:
                'Language code for results (e.g., "en", "de", "fr"). Default: auto-detect.',
            },
            time_range: {
              type: "string",
              description: "Filter by time range",
              enum: ["day", "week", "month", "year"],
            },
          },
          required: ["query"],
        },

        async execute(_toolCallId, params) {
          const {
            query,
            count = config.maxResults,
            category = "general",
            language,
            time_range,
          } = params;

          // Build search URL
          const url = new URL("/search", config.baseUrl);
          url.searchParams.set("q", query);
          url.searchParams.set("format", "json");
          url.searchParams.set("categories", category);

          if (language) {
            url.searchParams.set("language", language);
          }
          if (time_range) {
            url.searchParams.set("time_range", time_range);
          }

          try {
            const controller = new AbortController();
            const timeout = setTimeout(
              () => controller.abort(),
              config.timeoutMs
            );

            const response = await fetch(url.toString(), {
              signal: controller.signal,
              headers: {
                Accept: "application/json",
                "User-Agent": "OpenClaw-SearXNG-Plugin/1.0",
              },
            });
            clearTimeout(timeout);

            if (!response.ok) {
              return {
                content: [
                  {
                    type: "text",
                    text: `SearXNG returned HTTP ${response.status}: ${response.statusText}`,
                  },
                ],
                isError: true,
              };
            }

            const data = await response.json();
            const results = (data.results || []).slice(
              0,
              Math.min(count, 50)
            );

            if (results.length === 0) {
              return {
                content: [
                  {
                    type: "text",
                    text: `No results found for: "${query}"`,
                  },
                ],
                details: { query, resultCount: 0 },
              };
            }

            // Format results for the agent
            const formatted = results
              .map((r, i) => {
                const parts = [`${i + 1}. **${r.title || "Untitled"}**`];
                parts.push(`   URL: ${r.url || "N/A"}`);
                if (r.content) {
                  parts.push(`   ${r.content.slice(0, 300)}`);
                }
                if (r.engines && r.engines.length > 0) {
                  parts.push(`   Sources: ${r.engines.join(", ")}`);
                }
                if (r.publishedDate) {
                  parts.push(`   Published: ${r.publishedDate}`);
                }
                return parts.join("\n");
              })
              .join("\n\n");

            // Include suggestions and infoboxes if available
            let extra = "";
            if (data.suggestions && data.suggestions.length > 0) {
              extra += `\n\nRelated searches: ${data.suggestions.slice(0, 5).join(", ")}`;
            }
            if (data.infoboxes && data.infoboxes.length > 0) {
              const box = data.infoboxes[0];
              if (box.content) {
                extra += `\n\nInfobox (${box.infobox || ""}): ${box.content.slice(0, 200)}`;
              }
            }

            // Note unresponsive engines if any
            if (
              data.unresponsive_engines &&
              data.unresponsive_engines.length > 0
            ) {
              const engines = data.unresponsive_engines
                .map((e) => `${e[0]} (${e[1]})`)
                .join(", ");
              extra += `\n\n⚠️ Unresponsive engines: ${engines}`;
            }

            return {
              content: [
                {
                  type: "text",
                  text: `Search results for "${query}" (${results.length} results):\n\n${formatted}${extra}`,
                },
              ],
              details: {
                query,
                resultCount: results.length,
                category,
                engines: [
                  ...new Set(results.flatMap((r) => r.engines || [])),
                ],
              },
            };
          } catch (err) {
            const message =
              err.name === "AbortError"
                ? `SearXNG request timed out after ${config.timeoutMs}ms`
                : `SearXNG error: ${err.message || String(err)}`;

            api.logger.warn(`[searxng] ${message}`);

            return {
              content: [{ type: "text", text: message }],
              isError: true,
            };
          }
        },
      },
      { name: "searxng_search" }
    );
  },
};

export default searxngPlugin;
