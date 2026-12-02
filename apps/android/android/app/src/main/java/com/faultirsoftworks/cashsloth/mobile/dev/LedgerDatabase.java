package com.faultirsoftworks.cashsloth.mobile.dev;

import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;
import java.util.HashSet;
import java.util.Iterator;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Private, versioned Android SQLite adapter. No SQL or paths cross the bridge. */
public final class LedgerDatabase extends SQLiteOpenHelper {

  private static final long MAX_SAFE = 9007199254740991L;

  public LedgerDatabase(Context context) {
    this(context, "cash-sloth-development-v1.sqlite");
  }

  LedgerDatabase(Context context, String name) {
    super(context, name, null, 1);
    setWriteAheadLoggingEnabled(true);
  }

  @Override
  public void onConfigure(SQLiteDatabase db) {
    db.setForeignKeyConstraintsEnabled(true);
    db.execSQL("PRAGMA synchronous=FULL");
    try (Cursor cursor = db.rawQuery("PRAGMA busy_timeout=5000", null)) {
      cursor.moveToFirst();
    }
  }

  @Override
  public void onCreate(SQLiteDatabase db) {
    db.execSQL(
      "CREATE TABLE register_state (id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL, payload TEXT NOT NULL)"
    );
    db.execSQL(
      "CREATE TABLE sales (id TEXT PRIMARY KEY, checkout_key TEXT NOT NULL UNIQUE, completed_at TEXT NOT NULL, payload TEXT NOT NULL)"
    );
    db.execSQL(
      "CREATE TRIGGER sales_no_update BEFORE UPDATE ON sales BEGIN SELECT RAISE(ABORT, 'Immutable sale'); END"
    );
    db.execSQL(
      "CREATE TRIGGER sales_no_delete BEFORE DELETE ON sales BEGIN SELECT RAISE(ABORT, 'Immutable sale'); END"
    );
  }

  @Override
  public void onUpgrade(SQLiteDatabase db, int oldVersion, int newVersion) {
    throw new IllegalStateException(
      "Unsupported schema upgrade; data preserved"
    );
  }

  @Override
  public void onDowngrade(SQLiteDatabase db, int oldVersion, int newVersion) {
    throw new IllegalStateException(
      "Unsupported schema downgrade; data preserved"
    );
  }

  synchronized JSONObject load() throws JSONException {
    return read(getReadableDatabase());
  }

  private JSONObject read(SQLiteDatabase db) throws JSONException {
    try (
      Cursor cursor = db.rawQuery(
        "SELECT revision,payload FROM register_state WHERE id=1",
        null
      )
    ) {
      if (!cursor.moveToFirst()) return null;
      JSONObject state = new JSONObject(cursor.getString(1));
      validateState(state);
      require(integer(state, "revision") == cursor.getLong(0));
      return state;
    }
  }

  synchronized void initialize(JSONObject state) throws JSONException {
    validateState(state);
    require(
      integer(state, "revision") == 0 &&
        state.isNull("pending") &&
        state.isNull("receipt") &&
        state.getJSONObject("cart").getJSONArray("items").length() == 0
    );
    SQLiteDatabase db = getWritableDatabase();
    db.beginTransaction();
    try {
      if (read(db) == null) db.insertOrThrow(
        "register_state",
        null,
        stateValues(state)
      );
      db.setTransactionSuccessful();
    } finally {
      db.endTransaction();
    }
  }

  synchronized void save(long expected, JSONObject next) throws JSONException {
    validateState(next);
    SQLiteDatabase db = getWritableDatabase();
    db.beginTransaction();
    try {
      JSONObject old = read(db);
      require(old != null && integer(old, "revision") == expected);
      require(integer(next, "revision") == Math.addExact(expected, 1));
      JSONObject pending = old.optJSONObject("pending");
      JSONObject nextPending = next.optJSONObject("pending");
      if (pending != null) {
        require(
          same(old.get("cart"), next.get("cart")) &&
            same(old.get("products"), next.get("products"))
        );
        if (pending.getString("status").equals("confirmed")) require(
          same(pending, nextPending)
        );
        else if (nextPending != null) {
          JSONObject prepared = new JSONObject(nextPending.toString());
          prepared
            .put("status", "prepared")
            .put("cashReceivedRappen", JSONObject.NULL)
            .put("confirmedAt", JSONObject.NULL);
          require(same(pending, prepared));
        }
      } else if (nextPending != null) {
        require(
          nextPending.getString("status").equals("prepared") &&
            same(old.get("cart"), next.get("cart")) &&
            same(old.get("products"), next.get("products"))
        );
      }
      // Receipt acknowledgement cannot alter the catalog or the fresh cart.
      if (!old.isNull("receipt")) require(
        next.isNull("receipt") &&
          next.isNull("pending") &&
          same(old.get("cart"), next.get("cart")) &&
          same(old.get("products"), next.get("products"))
      );
      else require(next.isNull("receipt"));
      update(db, expected, next);
      db.setTransactionSuccessful();
    } finally {
      db.endTransaction();
    }
  }

  synchronized void complete(
    long expected,
    JSONObject sale,
    JSONObject next
  ) throws JSONException {
    validateState(next);
    keys(
      sale,
      "id",
      "idempotencyKey",
      "cartId",
      "cartRevision",
      "completedAt",
      "items",
      "subtotalRappen",
      "roundingAdjustmentRappen",
      "amountDueRappen",
      "payment"
    );
    keys(
      sale.getJSONObject("payment"),
      "method",
      "cashReceivedRappen",
      "cashAppliedRappen",
      "changeRappen",
      "operatorConfirmed",
      "confirmedAt"
    );
    SQLiteDatabase db = getWritableDatabase();
    db.beginTransaction();
    try {
      String key = identifier(sale, "idempotencyKey");
      try (
        Cursor cursor = db.rawQuery(
          "SELECT payload FROM sales WHERE checkout_key=?",
          new String[] { key }
        )
      ) {
        if (cursor.moveToFirst()) {
          require(same(new JSONObject(cursor.getString(0)), sale));
          db.setTransactionSuccessful();
          return; // Exact replay succeeds without consuming another cart.
        }
      }
      JSONObject old = read(db);
      require(old != null && integer(old, "revision") == expected);
      JSONObject pending = old.getJSONObject("pending");
      JSONObject cart = old.getJSONObject("cart");
      JSONObject payment = sale.getJSONObject("payment");
      require(
        pending.getString("status").equals("confirmed") &&
          key.equals(pending.getString("idempotencyKey"))
      );
      require(
        identifier(sale, "id").equals(key) &&
          sale.getString("cartId").equals(cart.getString("id")) &&
          integer(sale, "cartRevision") == integer(cart, "revision")
      );
      require(
        same(sale.get("items"), cart.get("items")) &&
          cart.getJSONArray("items").length() > 0
      );
      for (String field : new String[] {
        "subtotalRappen",
        "amountDueRappen",
        "roundingAdjustmentRappen",
      })
        require(same(sale.get(field), pending.get(field)));
      require(
        same(sale.get("completedAt"), pending.get("confirmedAt")) &&
          same(payment.get("confirmedAt"), pending.get("confirmedAt"))
      );
      require(
        payment.get("operatorConfirmed").equals(Boolean.TRUE) &&
          payment.getString("method").equals("cash")
      );
      long received = integer(pending, "cashReceivedRappen"),
        due = integer(pending, "amountDueRappen");
      require(
        integer(payment, "cashReceivedRappen") == received &&
          integer(payment, "cashAppliedRappen") == due &&
          integer(payment, "changeRappen") == received - due
      );
      require(
        integer(next, "revision") == expected + 1 &&
          next.isNull("pending") &&
          same(next.get("receipt"), sale) &&
          same(old.get("products"), next.get("products"))
      );
      require(
        next.getJSONObject("cart").getJSONArray("items").length() == 0 &&
          !next
            .getJSONObject("cart")
            .getString("id")
            .equals(cart.getString("id"))
      );
      ContentValues values = new ContentValues();
      values.put("id", key);
      values.put("checkout_key", key);
      values.put("completed_at", sale.getString("completedAt"));
      values.put("payload", sale.toString());
      db.insertOrThrow("sales", null, values);
      update(db, expected, next);
      db.setTransactionSuccessful();
    } finally {
      db.endTransaction();
    } // Only now may the plugin report success.
  }

  synchronized JSONArray recentSales() throws JSONException {
    JSONArray result = new JSONArray();
    try (
      Cursor cursor = getReadableDatabase().rawQuery(
        "SELECT payload FROM sales ORDER BY completed_at DESC, id DESC LIMIT 20",
        null
      )
    ) {
      while (cursor.moveToNext())
        result.put(new JSONObject(cursor.getString(0)));
    }
    return result;
  }

  private static ContentValues stateValues(
    JSONObject state
  ) throws JSONException {
    ContentValues values = new ContentValues();
    values.put("id", 1);
    values.put("revision", integer(state, "revision"));
    values.put("payload", state.toString());
    return values;
  }

  private static void update(
    SQLiteDatabase db,
    long expected,
    JSONObject next
  ) throws JSONException {
    require(
      db.update(
        "register_state",
        stateValues(next),
        "id=1 AND revision=?",
        new String[] { Long.toString(expected) }
      ) == 1
    );
  }

  private static void require(boolean condition) {
    if (!condition) throw new IllegalArgumentException(
      "Invalid or conflicting ledger operation"
    );
  }

  private static long integer(
    JSONObject object,
    String key
  ) throws JSONException {
    Object value = object.get(key);
    require(value instanceof Number);
    double number = ((Number) value).doubleValue();
    require(
      Double.isFinite(number) &&
        number == Math.rint(number) &&
        number >= 0 &&
        number <= MAX_SAFE
    );
    return ((Number) value).longValue();
  }

  private static String identifier(
    JSONObject object,
    String key
  ) throws JSONException {
    Object value = object.get(key);
    require(
      value instanceof String &&
        ((String) value).matches("[A-Za-z0-9][A-Za-z0-9._:-]{0,127}")
    );
    return (String) value;
  }

  private static void name(JSONObject object, String key) throws JSONException {
    Object value = object.get(key);
    require(value instanceof String);
    String text = (String) value;
    require(
      !text.trim().isEmpty() &&
        text.length() <= 200 &&
        !text.matches("(?s).*\\p{Cntrl}.*")
    );
  }

  private static void keys(JSONObject object, String... expected) {
    require(object.length() == expected.length);
    for (String key : expected) require(object.has(key));
  }

  private static void timestamp(
    JSONObject object,
    String key
  ) throws JSONException {
    String value = object.getString(key);
    require(
      value.matches("\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(?:\\.\\d+)?Z")
    );
    try {
      // java.time requires API 26; this boundary also supports Android API 24/25.
      java.text.SimpleDateFormat format = new java.text.SimpleDateFormat(
        "yyyy-MM-dd'T'HH:mm:ss'Z'",
        java.util.Locale.ROOT
      );
      format.setTimeZone(java.util.TimeZone.getTimeZone("UTC"));
      format.setLenient(false);
      format.parse(value.substring(0, 19) + "Z");
    } catch (java.text.ParseException error) {
      throw new IllegalArgumentException("Invalid timestamp");
    }
  }

  private static void validateState(JSONObject state) throws JSONException {
    require(state.toString().length() <= 2_000_000);
    keys(
      state,
      "schemaVersion",
      "revision",
      "products",
      "cart",
      "pending",
      "receipt"
    );
    require(integer(state, "schemaVersion") == 1);
    integer(state, "revision");
    JSONArray products = state.getJSONArray("products");
    require(products.length() == 6);
    Set<String> ids = new HashSet<>();
    for (int i = 0; i < 6; i++) {
      JSONObject product = products.getJSONObject(i);
      keys(product, "id", "name", "unitPriceRappen", "active", "color");
      require(ids.add(identifier(product, "id")));
      name(product, "name");
      integer(product, "unitPriceRappen");
      require(product.get("active") instanceof Boolean);
      require(
        product.getString("color").matches("emerald|lime|gold|blue|rose|slate")
      );
    }
    JSONObject cart = state.getJSONObject("cart");
    keys(cart, "id", "revision", "items", "subtotalRappen");
    identifier(cart, "id");
    integer(cart, "revision");
    JSONArray items = cart.getJSONArray("items");
    require(items.length() <= 1000);
    Set<String> lines = new HashSet<>();
    long subtotal = 0;
    for (int i = 0; i < items.length(); i++) {
      JSONObject item = items.getJSONObject(i);
      keys(
        item,
        "id",
        "productId",
        "variantId",
        "productName",
        "variantName",
        "unitPriceRappen",
        "quantity",
        "lineTotalRappen"
      );
      require(lines.add(identifier(item, "id")));
      identifier(item, "productId");
      identifier(item, "variantId");
      name(item, "productName");
      name(item, "variantName");
      long quantity = integer(item, "quantity");
      require(quantity >= 1 && quantity <= 9999);
      require(
        Math.multiplyExact(integer(item, "unitPriceRappen"), quantity) ==
          integer(item, "lineTotalRappen")
      );
      subtotal = Math.addExact(subtotal, integer(item, "lineTotalRappen"));
      require(subtotal <= MAX_SAFE);
    }
    require(subtotal == integer(cart, "subtotalRappen"));
    JSONObject pending = state.optJSONObject("pending");
    if (!state.isNull("pending")) {
      require(pending != null && state.isNull("receipt") && items.length() > 0);
      keys(
        pending,
        "idempotencyKey",
        "cartId",
        "cartRevision",
        "subtotalRappen",
        "roundingAdjustmentRappen",
        "amountDueRappen",
        "status",
        "cashReceivedRappen",
        "confirmedAt",
        "saleId",
        "createdAt"
      );
      identifier(pending, "idempotencyKey");
      timestamp(pending, "createdAt");
      require(
        pending.getString("cartId").equals(cart.getString("id")) &&
          integer(pending, "cartRevision") == integer(cart, "revision") &&
          integer(pending, "subtotalRappen") == subtotal
      );
      long due = integer(pending, "amountDueRappen");
      Object adjustment = pending.get("roundingAdjustmentRappen");
      require(
        adjustment instanceof Number &&
          ((Number) adjustment).doubleValue() == due - subtotal &&
          Math.abs(due - subtotal) <= 2 &&
          due % 5 == 0
      );
      require(pending.isNull("saleId"));
      if (pending.getString("status").equals("prepared")) require(
        pending.isNull("cashReceivedRappen") && pending.isNull("confirmedAt")
      );
      else {
        require(
          pending.getString("status").equals("confirmed") &&
            integer(pending, "cashReceivedRappen") >= due
        );
        timestamp(pending, "confirmedAt");
      }
    }
    if (!state.isNull("receipt")) require(
      state.optJSONObject("receipt") != null &&
        state.isNull("pending") &&
        items.length() == 0
    );
  }

  private static boolean same(Object left, Object right) throws JSONException {
    if (left == right) return true;
    if (left == null || right == null) return false;
    if (left instanceof JSONObject && right instanceof JSONObject) {
      JSONObject a = (JSONObject) left,
        b = (JSONObject) right;
      if (a.length() != b.length()) return false;
      Iterator<String> iterator = a.keys();
      while (iterator.hasNext()) {
        String key = iterator.next();
        if (!b.has(key) || !same(a.get(key), b.get(key))) return false;
      }
      return true;
    }
    if (left instanceof JSONArray && right instanceof JSONArray) {
      JSONArray a = (JSONArray) left,
        b = (JSONArray) right;
      if (a.length() != b.length()) return false;
      for (int i = 0; i < a.length(); i++) if (
        !same(a.get(i), b.get(i))
      ) return false;
      return true;
    }
    if (left instanceof Number && right instanceof Number) return (
      ((Number) left).doubleValue() == ((Number) right).doubleValue()
    );
    return left.equals(right);
  }
}
