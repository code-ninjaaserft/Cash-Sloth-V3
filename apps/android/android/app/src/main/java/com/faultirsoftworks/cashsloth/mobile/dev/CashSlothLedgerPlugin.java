package com.faultirsoftworks.cashsloth.mobile.dev;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONObject;

@CapacitorPlugin(name = "CashSlothLedger")
public class CashSlothLedgerPlugin extends Plugin {

  private LedgerDatabase database;

  @Override
  public void load() {
    database = new LedgerDatabase(getContext());
  }

  private interface Operation {
    JSObject run() throws Exception;
  }

  private void execute(PluginCall call, Operation operation) {
    // Capacitor dispatches plugin methods on its serial background handler.
    try {
      call.resolve(operation.run());
    } catch (Exception error) {
      // Do not log payloads. A bridge failure may follow a committed write.
      call.reject(
        "Speicherergebnis nicht bestätigt. Zustand erneut prüfen; kein weiteres Bargeld annehmen.",
        "STORAGE_UNCERTAIN"
      );
    }
  }

  private long revision(PluginCall call) throws Exception {
    Object value = call.getData().get("expectedRevision");
    if (
      !(value instanceof Number) ||
      ((Number) value).doubleValue() !=
        Math.rint(((Number) value).doubleValue()) ||
      ((Number) value).doubleValue() < 0 ||
      ((Number) value).doubleValue() > 9007199254740991d
    ) throw new IllegalArgumentException();
    return ((Number) value).longValue();
  }

  @PluginMethod
  public void load(PluginCall call) {
    execute(call, () -> {
      JSObject result = new JSObject();
      JSONObject state = database.load();
      result.put("state", state == null ? JSONObject.NULL : state);
      return result;
    });
  }

  @PluginMethod
  public void initialize(PluginCall call) {
    execute(call, () -> {
      database.initialize(call.getObject("state"));
      return new JSObject();
    });
  }

  @PluginMethod
  public void save(PluginCall call) {
    execute(call, () -> {
      database.save(revision(call), call.getObject("state"));
      return new JSObject();
    });
  }

  @PluginMethod
  public void complete(PluginCall call) {
    execute(call, () -> {
      database.complete(
        revision(call),
        call.getObject("sale"),
        call.getObject("state")
      );
      return new JSObject();
    });
  }

  @PluginMethod
  public void recentSales(PluginCall call) {
    execute(call, () -> {
      JSObject result = new JSObject();
      result.put("sales", database.recentSales());
      return result;
    });
  }

  @Override
  protected void handleOnDestroy() {
    if (database != null) database.close();
  }
}
