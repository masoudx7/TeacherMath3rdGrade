package ir.ostaddana.math3;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import ir.ostaddana.math3.billing.StoreBillingPlugin;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(StoreBillingPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
