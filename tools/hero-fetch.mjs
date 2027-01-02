// Standalone one-way public reader. No input stream, cookies, arguments,
// local files, server socket, personal configuration or model tools.
import {publicHeadlines} from '../server/hero-sources.mjs';
process.stdout.write(JSON.stringify(await publicHeadlines()));
