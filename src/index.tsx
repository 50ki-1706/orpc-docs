import { useMemo, useState } from "react";
import { Action, ActionPanel, Detail, Icon, List } from "@raycast/api";
import { useCachedPromise } from "@raycast/utils";
import { fetchDocs, fetchDocContent } from "./fetchDocs";
import type { DocEntry } from "./types";

const ALL_SECTIONS = "All Sections";

export default function SearchORPCDocumentation() {
  const [selectedSection, setSelectedSection] = useState<string>(ALL_SECTIONS);
  const {
    data: entries = [],
    isLoading,
    error,
  } = useCachedPromise(fetchDocs, [], { keepPreviousData: true });

  const sections = useMemo(
    () =>
      Array.from(new Set(entries.map((entry) => entry.section))).sort((a, b) => a.localeCompare(b)),
    [entries],
  );

  const filteredEntries = useMemo(
    () =>
      selectedSection === ALL_SECTIONS
        ? entries
        : entries.filter((entry) => entry.section === selectedSection),
    [entries, selectedSection],
  );

  const grouped = useMemo(() => groupBySection(filteredEntries), [filteredEntries]);

  if (error) {
    return (
      <List isLoading={false}>
        <List.EmptyView
          icon={Icon.ExclamationMark}
          title="Failed to load documentation"
          description={error.message}
        />
      </List>
    );
  }

  return (
    <List
      isLoading={isLoading}
      searchBarPlaceholder="Search oRPC documentation..."
      searchBarAccessory={
        <List.Dropdown
          tooltip="Select Section"
          value={selectedSection}
          onChange={setSelectedSection}
        >
          <List.Dropdown.Item title={ALL_SECTIONS} value={ALL_SECTIONS} />
          {sections.map((section) => (
            <List.Dropdown.Item key={section} title={section} value={section} />
          ))}
        </List.Dropdown>
      }
      throttle
    >
      {grouped.length === 0 && !isLoading ? (
        <List.EmptyView
          icon={Icon.Document}
          title="No documentation found"
          description="Try a different search"
        />
      ) : (
        grouped.map(([section, items]) => (
          <List.Section key={section} title={section}>
            {items.map((item) => (
              <List.Item
                key={item.url}
                icon={Icon.Document}
                title={item.title}
                subtitle={item.description}
                keywords={[item.section, item.description]}
                actions={
                  <ActionPanel>
                    <Action.Push
                      icon={Icon.Eye}
                      title="View Details"
                      target={<DocDetail entry={item} />}
                    />
                    <Action.OpenInBrowser url={item.url} />
                    <Action.CopyToClipboard content={item.url} title="Copy URL" />
                  </ActionPanel>
                }
              />
            ))}
          </List.Section>
        ))
      )}
    </List>
  );
}

function DocDetail({ entry }: { entry: DocEntry }) {
  const {
    data: content,
    isLoading,
    error,
  } = useCachedPromise(fetchDocContent, [entry.markdownUrl]);

  const actions = useMemo(
    () => (
      <ActionPanel>
        <Action.OpenInBrowser url={entry.url} />
        <Action.CopyToClipboard content={entry.url} title="Copy URL" />
      </ActionPanel>
    ),
    [entry.url],
  );

  const metadata = useMemo(
    () => (
      <Detail.Metadata>
        <Detail.Metadata.Label title="Section" text={entry.section} />
        <Detail.Metadata.Label title="URL" text={entry.url} />
      </Detail.Metadata>
    ),
    [entry.section, entry.url],
  );

  if (isLoading) {
    return (
      <Detail
        navigationTitle={entry.title}
        isLoading
        markdown={`Loading **${entry.title}**...`}
        actions={actions}
      />
    );
  }

  if (error) {
    const errorMarkdown = [
      `# ${entry.title}`,
      "",
      `Could not load the documentation content. ${error.message}`,
      "",
      "You can still open the page in your browser or copy the URL from the actions below.",
    ].join("\n");

    return <Detail navigationTitle={entry.title} markdown={errorMarkdown} actions={actions} />;
  }

  return (
    <Detail
      navigationTitle={entry.title}
      markdown={content}
      metadata={metadata}
      actions={actions}
    />
  );
}

function groupBySection(entries: DocEntry[]): [string, DocEntry[]][] {
  const map = new Map<string, DocEntry[]>();
  for (const entry of entries) {
    const list = map.get(entry.section) ?? [];
    list.push(entry);
    map.set(entry.section, list);
  }
  return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
}
