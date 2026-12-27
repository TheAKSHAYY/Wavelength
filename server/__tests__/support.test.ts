import { expect, it } from "vitest";
import { supportRecipient } from "../services/support.js";

it("hides payments unless both public recipient fields are configured", () => {
  expect(supportRecipient()).toBeNull();
  expect(supportRecipient("name@bank")).toBeNull();
  expect(supportRecipient("upi id", "Creator")).toBeNull();
  expect(supportRecipient("name@bank&am=100", "Creator")).toBeNull();
  expect(supportRecipient("name@bank", "Creator\nName")).toBeNull();
});

it("allows local payee names and trims public UPI settings", () => {
  expect(supportRecipient(" test.demo@bank ", " अक्षय ")).toEqual({ id: "test.demo@bank", payee: "अक्षय" });
});
