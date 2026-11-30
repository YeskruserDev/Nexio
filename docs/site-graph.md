# Site graph

Open the sidebar graph with `Ctrl+Alt+G`, from the app menu, or from the sidebar rail. **Auto** shows learned relationships. Create a named graph tab with **+**, add sites, then select a site and use **Link** to connect it. Dragging a site in a graph tab saves its position. You can also add links between visible sites in Auto, hide inferred links, and change a cluster’s name or color through site options.

## Controls and bookmarks

Use the sliders icon beside graph search to open **Filters**, **Display**, and **Forces**. Filter recent activity, minimum connection strength, and unconnected sites. Group by relationships, topic, or bookmark folder. Adjust node size, line thickness, label visibility, and halos. The forces control center pull, repulsion, link pull, and link distance. Settings are saved in the Nexio profile. **Reset defaults** restores factory controls, and **Reflow graph** reseeds the layout while preserving positions saved in manual graph tabs.

Node size follows recent site usage on a logarithmic scale. Turn off **Size nodes by usage** for uniform site nodes. In **Bookmarks**, squares are folder hubs and dashed links are learned connections. Switch off learned links to see only the folder structure. Use the folder picker to focus on a branch, or open **Graph view** from the Bookmark Library. A bookmark’s node menu can open its containing folder or move it using the library’s normal move dialog. Large libraries show a bounded subset and report how many bookmarks are visible. Choose a folder to narrow the view.

## Learning and storage

Learning starts with new browsing activity. It groups sites by hostname and counts tab switches, repeated same-tab moves, and distinct co-use windows. It combines those signals with topic similarity, related site families, and optional evidence from shared bookmark folders. Scoring downweights incidental connections to popular sites, and the graph keeps the strongest links around each node. Communities use a modularity-based grouping pass. Labels use a shared bookmark folder, topic, or site family when the members support it. Old signals fade, and automatic labels can be edited.

Auto uses regular browser tabs. Incognito, Google-session tabs, local addresses, URL paths, and raw titles are excluded from its saved data. Learned origins, counters, and topic scores stay in the local Nexio profile and may be included in profile backups. You can pause learning or clear its data in Graph options. Clearing browsing history also clears the learned graph. Graph tabs you build yourself keep the addresses and names you enter.

## Code map

| File | Responsibility |
| --- | --- |
| `lib/site-graph-topics.js` | Editable topic vocabulary and similarity scoring |
| `lib/site-graph.js` | Visit counters, relation thresholds, retention, community detection, and board edits |
| `main.js` and `preload.js` | Window and session checks, profile writes, and the browser UI bridge |
| `src/site-graph-layout.js` | Control definitions, force simulation, collision-aware labels, pan, zoom, and dragging |
| `src/site-graph-panel.js` | Sidebar tabs, saved controls, bookmark navigation, and node editing |

Run `node --test tests/site-graph.test.js` to check learning thresholds, topic grouping, privacy boundaries in saved signals, and manual edits.
