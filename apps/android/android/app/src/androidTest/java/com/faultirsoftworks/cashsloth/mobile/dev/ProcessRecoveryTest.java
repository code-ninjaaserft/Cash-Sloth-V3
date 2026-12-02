package com.faultirsoftworks.cashsloth.mobile.dev;

import static com.faultirsoftworks.cashsloth.mobile.dev.MobileUiTest.*;
import static org.junit.Assert.*;

import android.content.Context;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import org.json.JSONObject;
import org.junit.Assume;
import org.junit.Test;
import org.junit.runner.RunWith;

/** Five separate instrumentation runs, with adb force-stop between each phase. */
@RunWith(AndroidJUnit4.class)
public class ProcessRecoveryTest {

  @Test
  public void checkpoint() throws Exception {
    String phase = InstrumentationRegistry.getArguments().getString("phase");
    Assume.assumeNotNull(phase);
    Context context =
      InstrumentationRegistry.getInstrumentation().getTargetContext();
    assertTrue(context.getPackageName().endsWith(".qa"));
    if (phase.equals("setup")) context.deleteDatabase(
      "cash-sloth-development-v1.sqlite"
    );
    try (
      ActivityScenario<MainActivity> scenario = ActivityScenario.launch(
        MainActivity.class
      )
    ) {
      if (phase.equals("setup")) {
        waitFor(scenario, "document.querySelectorAll('.tile').length===6");
        evaluate(scenario, "document.querySelector('.tile').click()");
        waitFor(scenario, "document.querySelector('.cart-line')!==null");
        click(scenario, "Bar bezahlen →");
        click(scenario, "Bargeld erhalten · Verkauf buchen");
        click(scenario, "Nächster Verkauf →");
        waitFor(
          scenario,
          "!document.querySelector('dialog') && !document.querySelector('.tile').disabled"
        );
        evaluate(scenario, "document.querySelectorAll('.tile')[1].click()");
        waitFor(
          scenario,
          "document.querySelector('.cart-line').innerText.includes('Tee')"
        );
      } else if (phase.equals("draft")) {
        waitFor(
          scenario,
          "document.querySelector('.cart-line')?.innerText.includes('Tee')===true"
        );
        try (LedgerDatabase db = new LedgerDatabase(context)) {
          assertEquals(1, db.recentSales().length());
        }
        click(scenario, "Bar bezahlen →");
        waitFor(
          scenario,
          "document.querySelector('dialog')?.innerText.includes('CHF 3.00')===true"
        );
        try (LedgerDatabase db = new LedgerDatabase(context)) {
          context
            .getSharedPreferences("recovery-test", 0)
            .edit()
            .putString(
              "key",
              db.load().getJSONObject("pending").getString("idempotencyKey")
            )
            .commit();
        }
      } else if (phase.equals("prepared")) {
        waitFor(
          scenario,
          "document.querySelector('dialog')?.getAttribute('aria-label')==='Bar bezahlen'"
        );
        try (LedgerDatabase db = new LedgerDatabase(context)) {
          assertEquals(
            context
              .getSharedPreferences("recovery-test", 0)
              .getString("key", null),
            db.load().getJSONObject("pending").getString("idempotencyKey")
          );
          assertEquals(1, db.recentSales().length());
        }
      } else if (phase.equals("confirmed")) {
        waitFor(
          scenario,
          "document.querySelector('dialog')?.getAttribute('aria-label')==='Bargeld bestätigt'"
        );
        try (LedgerDatabase db = new LedgerDatabase(context)) {
          assertEquals(1, db.recentSales().length());
        }
        click(scenario, "Diesen Verkauf abschliessen");
        waitFor(
          scenario,
          "document.querySelector('dialog')?.getAttribute('aria-label')==='Verkauf gespeichert'"
        );
        try (LedgerDatabase db = new LedgerDatabase(context)) {
          assertEquals(2, db.recentSales().length());
          assertEquals(
            context
              .getSharedPreferences("recovery-test", 0)
              .getString("key", null),
            db.load().getJSONObject("receipt").getString("id")
          );
        }
      } else if (phase.equals("receipt")) {
        waitFor(
          scenario,
          "document.querySelector('dialog')?.getAttribute('aria-label')==='Verkauf gespeichert'"
        );
        try (LedgerDatabase db = new LedgerDatabase(context)) {
          assertEquals(2, db.recentSales().length());
        }
        click(scenario, "Nächster Verkauf →");
        waitFor(
          scenario,
          "document.querySelectorAll('.cart-line').length===0 && document.querySelectorAll('.tile').length===6"
        );
      } else fail("Unknown phase");
    }
    if (phase.equals("prepared")) {
      // Simulate process loss in the gap after durable physical-cash assertion.
      try (LedgerDatabase db = new LedgerDatabase(context)) {
        JSONObject state = db.load();
        long revision = state.getLong("revision");
        state.put("revision", revision + 1);
        JSONObject pending = state.getJSONObject("pending");
        pending
          .put("status", "confirmed")
          .put("cashReceivedRappen", pending.getLong("amountDueRappen"))
          .put("confirmedAt", java.time.Instant.now().toString());
        db.save(revision, state);
      }
    }
  }
}
