package com.faultirsoftworks.cashsloth.mobile.dev;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

  @Override
  public void onCreate(Bundle savedInstanceState) {
    registerPlugin(CashSlothLedgerPlugin.class);
    super.onCreate(savedInstanceState);
  }
}
