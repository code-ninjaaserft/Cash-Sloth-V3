package com.faultirsoftworks.cashsloth.mobile.dev;

import static com.faultirsoftworks.cashsloth.mobile.dev.MobileUiTest.*;
import static org.junit.Assert.*;

import android.content.Context;
import android.content.pm.ActivityInfo;
import android.graphics.Bitmap;
import android.os.SystemClock;
import android.view.MotionEvent;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.io.File;
import java.io.FileOutputStream;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class ResponsiveUiTest {

  private Context resetQa() {
    Context context =
      InstrumentationRegistry.getInstrumentation().getTargetContext();
    assertTrue(context.getPackageName().endsWith(".qa"));
    context.deleteDatabase("cash-sloth-development-v1.sqlite");
    return context;
  }

  private void capture(Context context, String name) throws Exception {
    // JS layout can precede the emulator compositor during rotation / IME animation.
    InstrumentationRegistry.getInstrumentation().waitForIdleSync();
    SystemClock.sleep(1000);
    InstrumentationRegistry.getInstrumentation().waitForIdleSync();
    Bitmap bitmap = InstrumentationRegistry.getInstrumentation()
      .getUiAutomation()
      .takeScreenshot();
    assertNotNull(bitmap);
    try (
      FileOutputStream stream = new FileOutputStream(
        new File(context.getExternalFilesDir(null), name)
      )
    ) {
      assertTrue(bitmap.compress(Bitmap.CompressFormat.PNG, 100, stream));
    } finally {
      bitmap.recycle();
    }
  }

  @Test
  public void rotationAndLargeAndroidTextPreserveExpandedCartAndCheckout() throws Exception {
    Context context = resetQa();
    try (
      ActivityScenario<MainActivity> scenario = ActivityScenario.launch(
        MainActivity.class
      )
    ) {
      scenario.onActivity(activity ->
        activity.setRequestedOrientation(
          ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
        )
      );
      waitFor(scenario, "document.querySelectorAll('.tile').length===6");
      evaluate(
        scenario,
        "(()=>{const tile=document.querySelector('.tile');for(let i=0;i<3;i++)tile.click();})()"
      );
      waitFor(scenario, "document.querySelector('.badge')?.innerText==='3'");
      capture(context, "mercurius-02-native-portrait.png");
      openCart(scenario);
      waitFor(scenario, "document.querySelector('output')?.innerText==='3'");
      scenario.onActivity(activity ->
        activity.setRequestedOrientation(
          ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE
        )
      );
      waitFor(
        scenario,
        "getComputedStyle(document.querySelector('main')).getPropertyValue('--split-view').trim()==='1' && document.querySelector('.selling > .cart-panel')!==null && !document.querySelector('dialog')"
      );
      assertEquals(
        "true",
        evaluate(
          scenario,
          "document.querySelector('output').innerText==='3' && document.documentElement.scrollWidth<=innerWidth && document.querySelector('.cart-panel').getBoundingClientRect().left>=document.querySelector('.catalog-panel').getBoundingClientRect().right"
        )
      );
      capture(context, "mercurius-02-native-landscape.png");
      scenario.onActivity(activity ->
        activity.getBridge().getWebView().getSettings().setTextZoom(150)
      );
      waitFor(scenario, "document.documentElement.scrollWidth<=innerWidth");
      assertEquals(
        "true",
        evaluate(
          scenario,
          "(()=>{const b=document.querySelector('.cart-checkout button').getBoundingClientRect();return b.top>=0&&b.bottom<=innerHeight;})()"
        )
      );
      scenario.onActivity(activity -> {
        activity.getBridge().getWebView().getSettings().setTextZoom(100);
        activity.setRequestedOrientation(
          ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
        );
      });
      waitFor(
        scenario,
        "document.querySelector('dialog[aria-label=\"Warenkorb\"]')!==null && document.querySelector('output')?.innerText==='3'"
      );
      click(scenario, "Bar bezahlen →");
      waitFor(
        scenario,
        "document.querySelector('dialog').getAttribute('aria-label')==='Bar bezahlen'"
      );
      evaluate(
        scenario,
        "(()=>{const input=document.querySelector('dialog input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'20.00');input.dispatchEvent(new Event('input',{bubbles:true}));})()"
      );
      scenario.onActivity(activity ->
        activity.setRequestedOrientation(
          ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE
        )
      );
      waitFor(
        scenario,
        "innerWidth>innerHeight && document.querySelector('dialog input')?.value==='20.00'"
      );
      assertEquals(
        "true",
        evaluate(
          scenario,
          "document.querySelector('dialog').innerText.includes('CHF 9.50')"
        )
      );
      click(scenario, "Bargeld erhalten · Verkauf buchen");
      waitFor(
        scenario,
        "document.querySelector('dialog').getAttribute('aria-label')==='Verkauf gespeichert'"
      );
      try (LedgerDatabase db = new LedgerDatabase(context)) {
        assertEquals(1, db.recentSales().length());
        assertEquals(
          3,
          db
            .recentSales()
            .getJSONObject(0)
            .getJSONArray("items")
            .getJSONObject(0)
            .getInt("quantity")
        );
      }
    }
  }

  @Test
  public void realSoftwareKeyboardKeepsEditorSaveActionInsideViewport() throws Exception {
    Context context = resetQa();
    try (
      ActivityScenario<MainActivity> scenario = ActivityScenario.launch(
        MainActivity.class
      )
    ) {
      scenario.onActivity(activity ->
        activity.setRequestedOrientation(
          ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
        )
      );
      waitFor(scenario, "document.querySelectorAll('.tile').length===6");
      click(scenario, "Produkte");
      evaluate(scenario, "document.querySelector('.product-edit').click()");
      waitFor(scenario, "document.querySelector('dialog input')!==null");
      JSONObject point = new JSONObject(
        evaluate(
          scenario,
          "(()=>{const r=document.querySelector('dialog input').getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2,viewportWidth:innerWidth};})()"
        )
      );
      int[] location = new int[2];
      float[] ratio = new float[1];
      scenario.onActivity(activity -> {
        activity.getBridge().getWebView().getLocationOnScreen(location);
        ratio[0] =
          activity.getBridge().getWebView().getWidth() /
          (float) point.optDouble("viewportWidth");
      });
      float x = location[0] + (float) point.getDouble("x") * ratio[0],
        y = location[1] + (float) point.getDouble("y") * ratio[0];
      long time = SystemClock.uptimeMillis();
      MotionEvent down = MotionEvent.obtain(
          time,
          time,
          MotionEvent.ACTION_DOWN,
          x,
          y,
          0
        ),
        up = MotionEvent.obtain(
          time,
          time + 50,
          MotionEvent.ACTION_UP,
          x,
          y,
          0
        );
      try {
        InstrumentationRegistry.getInstrumentation().sendPointerSync(down);
        InstrumentationRegistry.getInstrumentation().sendPointerSync(up);
      } finally {
        down.recycle();
        up.recycle();
      }
      AtomicBoolean ime = new AtomicBoolean();
      long deadline = SystemClock.elapsedRealtime() + 10000;
      while (SystemClock.elapsedRealtime() < deadline) {
        scenario.onActivity(activity -> {
          WindowInsetsCompat insets = ViewCompat.getRootWindowInsets(
            activity.getBridge().getWebView()
          );
          ime.set(
            insets != null && insets.isVisible(WindowInsetsCompat.Type.ime())
          );
        });
        if (ime.get()) break;
        SystemClock.sleep(100);
      }
      assertTrue("Android IME did not open", ime.get());
      SystemClock.sleep(500);
      waitFor(
        scenario,
        "(()=>{const d=document.querySelector('dialog').getBoundingClientRect();const b=document.querySelector('.sheet-actions button[type=submit]').getBoundingClientRect();return d.top>=0&&d.bottom<=innerHeight+1&&b.bottom<=innerHeight+1;})()"
      );
      capture(context, "mercurius-02-native-keyboard.png");
      JSONObject button = new JSONObject(
        evaluate(
          scenario,
          "(()=>{const r=document.querySelector('.sheet-actions button[type=submit]').getBoundingClientRect();return{bottom:r.bottom,viewportWidth:innerWidth};})()"
        )
      );
      AtomicBoolean aboveKeyboard = new AtomicBoolean();
      scenario.onActivity(activity -> {
        android.graphics.Point display = new android.graphics.Point();
        activity.getWindowManager().getDefaultDisplay().getRealSize(display);
        WindowInsetsCompat insets = ViewCompat.getRootWindowInsets(
          activity.getBridge().getWebView()
        );
        int[] viewLocation = new int[2];
        activity.getBridge().getWebView().getLocationOnScreen(viewLocation);
        double factor =
          activity.getBridge().getWebView().getWidth() /
          button.optDouble("viewportWidth");
        aboveKeyboard.set(
          insets != null &&
            viewLocation[1] + button.optDouble("bottom") * factor <=
              display.y -
                insets.getInsets(WindowInsetsCompat.Type.ime()).bottom +
                2
        );
      });
      assertTrue(
        "Save action is covered by the physical IME window",
        aboveKeyboard.get()
      );
      click(scenario, "Produkt speichern");
      waitFor(scenario, "!document.querySelector('dialog')");
    }
  }
}
