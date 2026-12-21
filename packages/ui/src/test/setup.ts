import "./dialog.ts";
// Before any test loads the API client, which keeps a reference to fetch.
import "./server.ts";

import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

Element.prototype.scrollIntoView = () => {};

afterEach(cleanup);
