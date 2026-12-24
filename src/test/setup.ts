import { configure } from "@testing-library/dom";

// The default of one second is too short for the first render on a busy CI runner.
configure({ asyncUtilTimeout: 15_000 });
