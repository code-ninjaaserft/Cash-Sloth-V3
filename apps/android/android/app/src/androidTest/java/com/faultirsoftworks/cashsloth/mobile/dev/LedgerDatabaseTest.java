package com.faultirsoftworks.cashsloth.mobile.dev;

import static org.junit.Assert.*;

import android.content.Context;
import android.database.Cursor;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class LedgerDatabaseTest {

  private Context context;
  private LedgerDatabase database;
  private String filename;

  @Before
  public void before() {
    context = InstrumentationRegistry.getInstrumentation().getTargetContext();
    filename = "mercurius-test-" + java.util.UUID.randomUUID() + ".sqlite";
    database = new LedgerDatabase(context, filename);
  }

  @After
  public void after() {
    database.close();
    context.deleteDatabase(filename);
  }

  private JSONObject seed() throws Exception {
    JSONArray products = new JSONArray();
    for (int i = 1; i <= 6; i++) products.put(
      new JSONObject()
        .put("id", "slot-" + i)
        .put("name", "Produkt " + i)
        .put("unitPriceRappen", 100)
        .put("active", true)
        .put("color", "emerald")
    );
    return new JSONObject()
      .put("schemaVersion", 1)
      .put("revision", 0)
      .put("products", products)
      .put(
        "cart",
        new JSONObject(
          "{\"id\":\"cart-1\",\"revision\":0,\"items\":[],\"subtotalRappen\":0}"
        )
      )
      .put("pending", JSONObject.NULL)
      .put("receipt", JSONObject.NULL);
  }

  private JSONObject prepared() throws Exception {
    JSONObject state = seed();
    database.initialize(state);
    JSONObject item = new JSONObject(
      "{\"id\":\"line-1\",\"productId\":\"slot-1\",\"variantId\":\"slot-1\",\"productName\":\"Produkt 1\",\"variantName\":\"Standard\",\"unitPriceRappen\":100,\"quantity\":1,\"lineTotalRappen\":100}"
    );
    state.put("revision", 1);
    state
      .getJSONObject("cart")
      .put("revision", 1)
      .put("subtotalRappen", 100)
      .getJSONArray("items")
      .put(item);
    database.save(0, state);
    state
      .put("revision", 2)
      .put(
        "pending",
        new JSONObject(
          "{\"idempotencyKey\":\"sale-1\",\"cartId\":\"cart-1\",\"cartRevision\":1,\"subtotalRappen\":100,\"amountDueRappen\":100,\"roundingAdjustmentRappen\":0,\"status\":\"prepared\",\"cashReceivedRappen\":null,\"confirmedAt\":null,\"saleId\":null,\"createdAt\":\"2026-11-30T12:00:00.000Z\"}"
        )
      );
    database.save(1, state);
    return state;
  }

  private JSONObject confirmed() throws Exception {
    JSONObject state = prepared();
    state.put("revision", 3);
    state
      .getJSONObject("pending")
      .put("status", "confirmed")
      .put("cashReceivedRappen", 200)
      .put("confirmedAt", "2026-11-30T12:01:00.000Z");
    database.save(2, state);
    return state;
  }

  private JSONObject sale(JSONObject state) throws Exception {
    return new JSONObject()
      .put("id", "sale-1")
      .put("idempotencyKey", "sale-1")
      .put("cartId", "cart-1")
      .put("cartRevision", 1)
      .put("items", state.getJSONObject("cart").getJSONArray("items"))
      .put("subtotalRappen", 100)
      .put("amountDueRappen", 100)
      .put("roundingAdjustmentRappen", 0)
      .put("completedAt", "2026-11-30T12:01:00.000Z")
      .put(
        "payment",
        new JSONObject(
          "{\"method\":\"cash\",\"operatorConfirmed\":true,\"cashReceivedRappen\":200,\"cashAppliedRappen\":100,\"changeRappen\":100,\"confirmedAt\":\"2026-11-30T12:01:00.000Z\"}"
        )
      );
  }

  private JSONObject completed(
    JSONObject state,
    JSONObject sale
  ) throws Exception {
    JSONObject next = new JSONObject(state.toString());
    return next
      .put("revision", 4)
      .put("pending", JSONObject.NULL)
      .put("receipt", sale)
      .put(
        "cart",
        new JSONObject(
          "{\"id\":\"cart-2\",\"revision\":0,\"items\":[],\"subtotalRappen\":0}"
        )
      );
  }

  @Test
  public void initializationCatalogDraftAndVersionSurviveReopen() throws Exception {
    JSONObject state = seed();
    database.initialize(state);
    database.initialize(seed());
    state.put("revision", 1);
    state
      .getJSONArray("products")
      .getJSONObject(0)
      .put("name", "Espresso")
      .put("unitPriceRappen", 420);
    database.save(0, state);
    database.close();
    database = new LedgerDatabase(context, filename);
    assertEquals(6, database.load().getJSONArray("products").length());
    assertEquals(
      "Espresso",
      database
        .load()
        .getJSONArray("products")
        .getJSONObject(0)
        .getString("name")
    );
    assertEquals(1, database.getReadableDatabase().getVersion());
    try (
      Cursor cursor = database
        .getReadableDatabase()
        .rawQuery("PRAGMA synchronous", null)
    ) {
      assertTrue(cursor.moveToFirst());
      assertEquals(2, cursor.getInt(0));
    }
  }

  @Test
  public void atomicSaleSurvivesReopenAndRecordsAreImmutable() throws Exception {
    JSONObject state = confirmed(),
      sale = sale(state);
    database.complete(3, sale, completed(state, sale));
    database.close();
    database = new LedgerDatabase(context, filename);
    assertEquals(1, database.recentSales().length());
    assertEquals(
      0,
      database.load().getJSONObject("cart").getJSONArray("items").length()
    );
    assertEquals(
      "sale-1",
      database.load().getJSONObject("receipt").getString("id")
    );
    assertThrows(Exception.class, () ->
      database.getWritableDatabase().execSQL("DELETE FROM sales")
    );
    assertThrows(Exception.class, () ->
      database
        .getWritableDatabase()
        .execSQL("UPDATE sales SET completed_at='changed'")
    );
  }

  @Test
  public void rollbackOfStateWriteRollsBackSaleButKeepsCashAssertion() throws Exception {
    JSONObject state = confirmed(),
      sale = sale(state);
    database
      .getWritableDatabase()
      .execSQL(
        "CREATE TRIGGER fail_state BEFORE UPDATE ON register_state BEGIN SELECT RAISE(ABORT,'test disk failure'); END"
      );
    assertThrows(Exception.class, () ->
      database.complete(3, sale, completed(state, sale))
    );
    assertEquals(0, database.recentSales().length());
    assertEquals(
      "confirmed",
      database.load().getJSONObject("pending").getString("status")
    );
    assertEquals(
      1,
      database.load().getJSONObject("cart").getJSONArray("items").length()
    );
    database.getWritableDatabase().execSQL("DROP TRIGGER fail_state");
    database.complete(3, sale, completed(state, sale));
    assertEquals(1, database.recentSales().length());
  }

  @Test
  public void duplicateBookingIsIdempotentAndConflictingReplayRejected() throws Exception {
    JSONObject state = confirmed(),
      sale = sale(state),
      next = completed(state, sale);
    database.complete(3, sale, next);
    database.complete(3, sale, next);
    assertEquals(1, database.recentSales().length());
    JSONObject changed = new JSONObject(sale.toString()).put(
      "amountDueRappen",
      105
    );
    assertThrows(Exception.class, () -> database.complete(3, changed, next));
    assertEquals(1, database.recentSales().length());
  }

  @Test
  public void confirmedCashCannotBeCancelledOrCartChanged() throws Exception {
    JSONObject state = confirmed();
    JSONObject cancelled = new JSONObject(state.toString())
      .put("revision", 4)
      .put("pending", JSONObject.NULL);
    assertThrows(Exception.class, () -> database.save(3, cancelled));
    assertEquals(3, database.load().getLong("revision"));
  }

  @Test
  public void staleRevisionAndInvalidPricesNamesAndVersionsAreRejected() throws Exception {
    JSONObject state = seed();
    database.initialize(state);
    JSONObject invalid = new JSONObject(state.toString()).put("revision", 1);
    invalid
      .getJSONArray("products")
      .getJSONObject(0)
      .put("unitPriceRappen", -1);
    assertThrows(Exception.class, () -> database.save(0, invalid));
    invalid
      .getJSONArray("products")
      .getJSONObject(0)
      .put("unitPriceRappen", 1.5);
    assertThrows(Exception.class, () -> database.save(0, invalid));
    invalid
      .getJSONArray("products")
      .getJSONObject(0)
      .put("unitPriceRappen", 100)
      .put("name", "");
    assertThrows(Exception.class, () -> database.save(0, invalid));
    JSONObject version = new JSONObject(state.toString())
      .put("schemaVersion", 2)
      .put("revision", 1);
    assertThrows(Exception.class, () -> database.save(0, version));
    JSONObject stale = new JSONObject(state.toString()).put("revision", 2);
    assertThrows(Exception.class, () -> database.save(1, stale));
    assertEquals(0, database.load().getLong("revision"));
  }

  @Test
  public void preparedAndConfirmedAttemptsSurviveRestartWithoutAutoBooking() throws Exception {
    prepared();
    database.close();
    database = new LedgerDatabase(context, filename);
    assertEquals(
      "prepared",
      database.load().getJSONObject("pending").getString("status")
    );
    assertEquals(0, database.recentSales().length());
    JSONObject state = database.load().put("revision", 3);
    state
      .getJSONObject("pending")
      .put("status", "confirmed")
      .put("cashReceivedRappen", 100)
      .put("confirmedAt", "2026-11-30T12:01:00Z");
    database.save(2, state);
    database.close();
    database = new LedgerDatabase(context, filename);
    assertEquals(
      "confirmed",
      database.load().getJSONObject("pending").getString("status")
    );
    assertEquals(0, database.recentSales().length());
  }
}
