package com.faultirsoftworks.cashsloth.mobile.dev;

import static org.junit.Assert.*;

import android.os.SystemClock;
import androidx.lifecycle.Lifecycle;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.Test;
import org.junit.runner.RunWith;

/** Runs the packaged React UI through the real bridge and Android SQLite. */
@RunWith(AndroidJUnit4.class)
public class MobileUiTest {

  static String evaluate(
    ActivityScenario<MainActivity> scenario,
    String expression
  ) throws Exception {
    AtomicReference<String> result = new AtomicReference<>();
    CountDownLatch done = new CountDownLatch(1);
    scenario.onActivity(activity ->
      activity
        .getBridge()
        .getWebView()
        .evaluateJavascript(expression, value -> {
          result.set(value);
          done.countDown();
        })
    );
    assertTrue(
      "JavaScript callback timed out",
      done.await(10, TimeUnit.SECONDS)
    );
    return result.get();
  }

  static void waitFor(
    ActivityScenario<MainActivity> scenario,
    String expression
  ) throws Exception {
    long deadline = SystemClock.elapsedRealtime() + 15000;
    while (SystemClock.elapsedRealtime() < deadline) {
      if ("true".equals(evaluate(scenario, expression))) return;
      SystemClock.sleep(100);
    }
    fail(
      "UI condition timed out: " +
        expression +
        "; text=" +
        evaluate(scenario, "document.body.innerText")
    );
  }

  static void click(
    ActivityScenario<MainActivity> scenario,
    String label
  ) throws Exception {
    String text = org.json.JSONObject.quote(label);
    waitFor(
      scenario,
      "Array.from((Array.from(document.querySelectorAll('dialog[open]')).pop()||document).querySelectorAll('button')).some(b=>b.textContent.trim()===" +
        text +
        "&&!b.disabled)"
    );
    evaluate(
      scenario,
      "Array.from((Array.from(document.querySelectorAll('dialog[open]')).pop()||document).querySelectorAll('button')).find(b=>b.textContent.trim()===" +
        text +
        ").click()"
    );
  }

  static void openCart(
    ActivityScenario<MainActivity> scenario
  ) throws Exception {
    waitFor(
      scenario,
      "document.querySelector('.cart-summary')!==null || document.querySelector('.cart-panel')!==null"
    );
    evaluate(scenario, "document.querySelector('.cart-summary')?.click()");
    waitFor(
      scenario,
      "document.querySelector('.cart-panel')?.getClientRects().length>0"
    );
  }

  @Test
  public void packagedOfflineSaleCatalogAndLifecycleUseRealPersistence() throws Exception {
    android.content.Context context =
      InstrumentationRegistry.getInstrumentation().getTargetContext();
    assertTrue(context.getPackageName().endsWith(".qa"));
    // This test build has a separate sandbox from the delivered debug app.
    context.deleteDatabase("cash-sloth-development-v1.sqlite");
    try (
      ActivityScenario<MainActivity> scenario = ActivityScenario.launch(
        MainActivity.class
      )
    ) {
      waitFor(scenario, "document.querySelectorAll('.tile').length===6");
      click(scenario, "Produkte");
      evaluate(scenario, "document.querySelector('.product-edit').click()");
      waitFor(scenario, "document.querySelector('dialog[open] input')!==null");
      evaluate(
        scenario,
        "(()=>{const inputs=document.querySelectorAll('dialog input');const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;set.call(inputs[0],'Pixel Kaffee');inputs[0].dispatchEvent(new Event('input',{bubbles:true}));set.call(inputs[1],'4.03');inputs[1].dispatchEvent(new Event('input',{bubbles:true}));})()"
      );
      click(scenario, "Produkt speichern");
      waitFor(scenario, "!document.querySelector('dialog')");
      click(scenario, "Verkaufen");
      evaluate(scenario, "document.querySelector('.tile').click()");
      openCart(scenario);
      scenario.moveToState(Lifecycle.State.CREATED);
      scenario.moveToState(Lifecycle.State.RESUMED);
      waitFor(
        scenario,
        "document.querySelector('.cart-line').innerText.includes('Pixel Kaffee')"
      );
      assertEquals(
        "true",
        evaluate(scenario, "document.documentElement.scrollWidth<=innerWidth")
      );
      click(scenario, "Bar bezahlen →");
      waitFor(
        scenario,
        "document.querySelector('dialog').innerText.includes('CHF 4.05')"
      );
      click(scenario, "Bargeld erhalten · Verkauf buchen");
      waitFor(
        scenario,
        "document.querySelector('dialog').innerText.includes('Verkauf gespeichert')"
      );
      click(scenario, "Nächster Verkauf →");
      click(scenario, "Verkäufe");
      waitFor(scenario, "document.querySelectorAll('.sale-row').length===1");
      scenario.recreate();
      waitFor(scenario, "document.querySelectorAll('.tile').length===6");
      click(scenario, "Verkäufe");
      waitFor(scenario, "document.querySelectorAll('.sale-row').length===1");
      evaluate(scenario, "document.querySelector('.sale-row').click()");
      waitFor(
        scenario,
        "document.querySelector('dialog').innerText.includes('Pixel Kaffee')"
      );
      assertEquals(
        "true",
        evaluate(
          scenario,
          "document.querySelector('dialog').innerText.includes('CHF 4.03') && document.querySelector('dialog').innerText.includes('CHF 4.05')"
        )
      );
    }
  }
}
