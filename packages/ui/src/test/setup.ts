import "./dialog.ts";

import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

Element.prototype.scrollIntoView = () => {};

afterEach(cleanup);
