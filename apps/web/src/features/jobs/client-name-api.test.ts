import { describe, expect, it } from "vitest";

import { jobCreateSchema, jobUpdateSchema } from "@harly/validators";

describe("jobs API clientName contract", () => {
  it("accepts clientName when creating a job", () => {
    const result = jobCreateSchema.parse({
      title: "Account Executive",
      description: "",
      clientName: "Acme India",
    });

    expect(result.clientName).toBe("Acme India");
  });

  it("accepts clientName when updating a job", () => {
    const result = jobUpdateSchema.parse({ clientName: "New Client" });
    expect(result).toEqual({ clientName: "New Client" });
  });

  it("keeps clientName optional in a partial update", () => {
    const result = jobUpdateSchema.parse({ title: "Updated title" });
    expect(result).not.toHaveProperty("clientName");
  });

  it("allows clientName to be cleared explicitly", () => {
    const result = jobUpdateSchema.parse({ clientName: null });
    expect(result).toEqual({ clientName: null });
  });
});
