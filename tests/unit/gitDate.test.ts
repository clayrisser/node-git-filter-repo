import { describe, expect, it } from "vitest";
import GitDate from "../../src/gitDate";
import { Time } from "../../src/types";

const gitDate = new GitDate();

describe("gitDate", () => {
  it("parses a git date into a timestamp and a second-based offset", () => {
    expect(gitDate.dateFromGitDate("1609459200 +0530")).toEqual([
      1609459200,
      5 * Time.Hour + 30 * Time.Minute,
    ]);
    expect(gitDate.dateFromGitDate("1609459200 -0800")).toEqual([1609459200, -8 * Time.Hour]);
    expect(gitDate.dateFromGitDate("1609459200")).toEqual([1609459200, 0]);
  });

  it("round-trips every offset git can emit", () => {
    for (let hours = -12; hours <= 14; hours++) {
      for (const minutes of [0, 30, 45]) {
        const sign = hours < 0 ? "-" : "+";
        const gitTimezone = `${sign}${String(Math.abs(hours)).padStart(
          2,
          "0",
        )}${String(minutes).padStart(2, "0")}`;
        const parsed = gitDate.dateFromGitDate(`1609459200 ${gitTimezone}`);
        expect(gitDate.gitDateFromDate(parsed)).toBe(`1609459200 ${gitTimezone}`);
      }
    }
  });

  it("accepts the colon-separated offset form", () => {
    expect(gitDate.timezoneFromGitTimezone("+05:30")).toBe(5 * Time.Hour + 30 * Time.Minute);
  });

  it("rejects malformed offsets", () => {
    expect(() => gitDate.timezoneFromGitTimezone("bogus")).toThrow(/invalid git timezone/);
    expect(() => gitDate.timezoneFromGitTimezone("+0x30")).toThrow(/invalid git timezone/);
  });
});
