package ir.ostaddana.math3.billing;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.ServiceConnection;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.os.IBinder;
import android.os.Parcel;
import android.os.RemoteException;

import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.IntentSenderRequest;
import androidx.activity.result.contract.ActivityResultContracts;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

/**
 * Native Capacitor Android Bridge for Cafe Bazaar & Myket In-App Billing (IInAppBillingService v3).
 * Compiles with standard Android SDK without external JitPack/Maven dependencies.
 */
@CapacitorPlugin(name = "StoreBilling")
public class StoreBillingPlugin extends Plugin {

    private static final String IAB_DESCRIPTOR = "com.android.vending.billing.IInAppBillingService";
    private static final int TX_IS_BILLING_SUPPORTED = IBinder.FIRST_CALL_TRANSACTION;
    private static final int TX_GET_BUY_INTENT = IBinder.FIRST_CALL_TRANSACTION + 2;
    private static final int TX_GET_PURCHASES = IBinder.FIRST_CALL_TRANSACTION + 3;
    private static final int TX_CONSUME_PURCHASE = IBinder.FIRST_CALL_TRANSACTION + 4;

    private static final String BAZAAR_PACKAGE = "com.farsitel.bazaar";
    private static final String BAZAAR_ACTION = "ir.cafebazaar.pardakht.InAppBillingService.BIND";
    private static final String MYKET_PACKAGE = "ir.mservices.market";
    private static final String MYKET_ACTION = "ir.mservices.market.InAppBillingService.BIND";

    private static final int BILLING_RESULT_OK = 0;
    private static final int BILLING_RESULT_USER_CANCELED = 1;
    private static final int BILLING_RESULT_ITEM_ALREADY_OWNED = 7;

    private ActivityResultLauncher<IntentSenderRequest> purchaseLauncher;
    private PluginCall pendingPurchaseCall;
    private String pendingMarket;
    private String pendingSku;

    @Override
    public void load() {
        purchaseLauncher = getActivity().registerForActivityResult(
            new ActivityResultContracts.StartIntentSenderForResult(),
            result -> {
                PluginCall call = pendingPurchaseCall;
                String market = pendingMarket;
                String sku = pendingSku;
                pendingPurchaseCall = null;
                pendingMarket = null;
                pendingSku = null;

                if (call == null) {
                    return;
                }

                Intent data = result.getData();
                int responseCode = data != null ? data.getIntExtra("RESPONSE_CODE", -1) : -1;

                if (result.getResultCode() != Activity.RESULT_OK) {
                    call.reject("پرداخت توسط کاربر لغو شد.", "USER_CANCELED");
                    return;
                }

                if (responseCode != BILLING_RESULT_OK) {
                    if (responseCode == BILLING_RESULT_USER_CANCELED) {
                        call.reject("پرداخت توسط کاربر لغو شد.", "USER_CANCELED");
                    } else if (responseCode == BILLING_RESULT_ITEM_ALREADY_OWNED) {
                        call.reject("این محصول قبلاً خریداری شده است. از دکمه بازیابی خریدها استفاده کنید.", "ITEM_ALREADY_OWNED");
                    } else {
                        call.reject("تراکنش در مارکت تکمیل نشد (کد: " + responseCode + ")", "MARKET_ERROR");
                    }
                    return;
                }

                String purchaseData = data.getStringExtra("INAPP_PURCHASE_DATA");
                String dataSignature = data.getStringExtra("INAPP_DATA_SIGNATURE");

                if (purchaseData == null || purchaseData.isEmpty()) {
                    call.reject("اطلاعات رسید خرید از مارکت دریافت نشد.", "EMPTY_RECEIPT");
                    return;
                }

                try {
                    JSONObject receiptJson = new JSONObject(purchaseData);
                    JSObject ret = new JSObject();
                    ret.put("market", market);
                    ret.put("sku", receiptJson.optString("productId", sku));
                    ret.put("purchaseToken", receiptJson.optString("purchaseToken", ""));
                    ret.put("orderId", receiptJson.optString("orderId", ""));
                    ret.put("developerPayload", receiptJson.optString("developerPayload", ""));
                    ret.put("purchaseTime", receiptJson.optLong("purchaseTime", System.currentTimeMillis()));
                    ret.put("rawPurchaseData", purchaseData);
                    ret.put("signature", dataSignature != null ? dataSignature : "");
                    call.resolve(ret);
                } catch (Exception ex) {
                    call.reject("خطا در پردازش رسید خرید مارکت: " + ex.getMessage(), "PARSE_ERROR");
                }
            }
        );
    }

    @PluginMethod
    public void isMarketAvailable(PluginCall call) {
        JSObject result = new JSObject();
        boolean bazaarInstalled = isPackageInstalled(BAZAAR_PACKAGE);
        boolean myketInstalled = isPackageInstalled(MYKET_PACKAGE);

        result.put("bazaarInstalled", bazaarInstalled);
        result.put("myketInstalled", myketInstalled);
        result.put("bazaarBillingSupported", bazaarInstalled && probeBillingSupported(BAZAAR_PACKAGE, BAZAAR_ACTION));
        result.put("myketBillingSupported", myketInstalled && probeBillingSupported(MYKET_PACKAGE, MYKET_ACTION));
        call.resolve(result);
    }

    @PluginMethod
    public void purchase(PluginCall call) {
        String market = call.getString("market", "bazaar");
        String sku = call.getString("sku", "");
        String requestedType = call.getString("itemType", "inapp");
        String developerPayload = call.getString("developerPayload", "");

        if (sku == null || sku.trim().isEmpty()) {
            call.reject("شناسه محصول (SKU) مشخص نشده است.", "INVALID_SKU");
            return;
        }

        if (pendingPurchaseCall != null) {
            call.reject("یک فرآیند خرید دیگر در حال انجام است.", "PURCHASE_IN_PROGRESS");
            return;
        }

        String marketPkg = "myket".equals(market) ? MYKET_PACKAGE : BAZAAR_PACKAGE;
        String marketAction = "myket".equals(market) ? MYKET_ACTION : BAZAAR_ACTION;

        if (!isPackageInstalled(marketPkg)) {
            call.reject("اپلیکیشن مارکت روی گوشی نصب نیست.", "MARKET_NOT_INSTALLED");
            return;
        }

        new Thread(() -> {
            BillingConnection conn = bindBillingService(marketPkg, marketAction);
            if (conn == null || conn.binder == null) {
                call.reject("امکان اتصال به سرویس پرداخت مارکت وجود ندارد.", "SERVICE_UNAVAILABLE");
                return;
            }

            try {
                String appPkg = getContext().getPackageName();
                String itemType = requestedType;
                if ("subs".equals(itemType) && isBillingSupported(conn.binder, appPkg, "subs") != BILLING_RESULT_OK) {
                    itemType = "inapp";
                }

                Bundle buyBundle = getBuyIntent(conn.binder, appPkg, sku, itemType, developerPayload);
                if (buyBundle == null) {
                    call.reject("پاسخی از سرویس پرداخت مارکت دریافت نشد.", "SERVICE_UNAVAILABLE");
                    return;
                }

                int responseCode = buyBundle.getInt("RESPONSE_CODE", -1);
                if (responseCode == BILLING_RESULT_ITEM_ALREADY_OWNED) {
                    call.reject("این محصول قبلاً خریداری شده است.", "ITEM_ALREADY_OWNED");
                    return;
                }
                if (responseCode != BILLING_RESULT_OK) {
                    call.reject("خطا در آماده‌سازی پرداخت مارکت (کد: " + responseCode + ")", "MARKET_ERROR");
                    return;
                }

                PendingIntent buyIntent = buyBundle.getParcelable("BUY_INTENT");
                if (buyIntent == null) {
                    call.reject("پنجره پرداخت مارکت در دسترس نیست.", "INTENT_MISSING");
                    return;
                }

                pendingPurchaseCall = call;
                pendingMarket = market;
                pendingSku = sku;

                getActivity().runOnUiThread(() -> {
                    try {
                        IntentSenderRequest req = new IntentSenderRequest.Builder(buyIntent.getIntentSender()).build();
                        purchaseLauncher.launch(req);
                    } catch (Exception ex) {
                        pendingPurchaseCall = null;
                        pendingMarket = null;
                        pendingSku = null;
                        call.reject("خطا در باز کردن صفحه پرداخت مارکت: " + ex.getMessage(), "LAUNCH_FAILED");
                    }
                });
            } catch (Exception ex) {
                call.reject("خطا در ارتباط با سرویس پرداخت: " + ex.getMessage(), "BILLING_EXCEPTION");
            } finally {
                safeUnbind(conn.connection);
            }
        }).start();
    }

    @PluginMethod
    public void getPurchases(PluginCall call) {
        String market = call.getString("market", "bazaar");
        String marketPkg = "myket".equals(market) ? MYKET_PACKAGE : BAZAAR_PACKAGE;
        String marketAction = "myket".equals(market) ? MYKET_ACTION : BAZAAR_ACTION;

        if (!isPackageInstalled(marketPkg)) {
            JSObject empty = new JSObject();
            empty.put("purchases", new JSArray());
            call.resolve(empty);
            return;
        }

        new Thread(() -> {
            BillingConnection conn = bindBillingService(marketPkg, marketAction);
            if (conn == null || conn.binder == null) {
                call.reject("سرویس پرداخت مارکت در دسترس نیست.", "SERVICE_UNAVAILABLE");
                return;
            }

            try {
                String appPkg = getContext().getPackageName();
                JSArray list = new JSArray();
                collectPurchasesForType(conn.binder, appPkg, "inapp", market, list);
                if (isBillingSupported(conn.binder, appPkg, "subs") == BILLING_RESULT_OK) {
                    collectPurchasesForType(conn.binder, appPkg, "subs", market, list);
                }

                JSObject res = new JSObject();
                res.put("purchases", list);
                call.resolve(res);
            } catch (Exception ex) {
                call.reject("خطا در دریافت لیست خریدها: " + ex.getMessage(), "QUERY_FAILED");
            } finally {
                safeUnbind(conn.connection);
            }
        }).start();
    }

    @PluginMethod
    public void consumePurchase(PluginCall call) {
        String market = call.getString("market", "bazaar");
        String purchaseToken = call.getString("purchaseToken", "");
        if (purchaseToken == null || purchaseToken.trim().isEmpty()) {
            call.reject("purchaseToken الزامی است.", "INVALID_TOKEN");
            return;
        }

        String marketPkg = "myket".equals(market) ? MYKET_PACKAGE : BAZAAR_PACKAGE;
        String marketAction = "myket".equals(market) ? MYKET_ACTION : BAZAAR_ACTION;

        new Thread(() -> {
            BillingConnection conn = bindBillingService(marketPkg, marketAction);
            if (conn == null || conn.binder == null) {
                call.reject("امکان اتصال به سرویس مصرف بسته وجود ندارد.", "SERVICE_UNAVAILABLE");
                return;
            }

            try {
                int code = sendConsumePurchase(conn.binder, getContext().getPackageName(), purchaseToken);
                JSObject res = new JSObject();
                res.put("consumed", code == BILLING_RESULT_OK);
                res.put("responseCode", code);
                call.resolve(res);
            } catch (Exception ex) {
                call.reject("خطا در مصرف بسته خریداری‌شده: " + ex.getMessage(), "CONSUME_FAILED");
            } finally {
                safeUnbind(conn.connection);
            }
        }).start();
    }

    private void collectPurchasesForType(IBinder binder, String appPkg, String type, String market, JSArray out) throws RemoteException {
        Bundle bundle = sendGetPurchases(binder, appPkg, type);
        if (bundle == null || bundle.getInt("RESPONSE_CODE", -1) != BILLING_RESULT_OK) {
            return;
        }
        ArrayList<String> dataList = bundle.getStringArrayList("INAPP_PURCHASE_DATA_LIST");
        ArrayList<String> sigList = bundle.getStringArrayList("INAPP_DATA_SIGNATURE_LIST");
        if (dataList == null) {
            return;
        }
        for (int i = 0; i < dataList.size(); i++) {
            try {
                String raw = dataList.get(i);
                JSONObject json = new JSONObject(raw);
                JSObject item = new JSObject();
                item.put("provider", market);
                item.put("sku", json.optString("productId", ""));
                item.put("purchaseToken", json.optString("purchaseToken", ""));
                item.put("orderId", json.optString("orderId", ""));
                item.put("developerPayload", json.optString("developerPayload", ""));
                item.put("signature", sigList != null && i < sigList.size() ? sigList.get(i) : "");
                out.put(item);
            } catch (Exception ignored) {
            }
        }
    }

    private boolean isPackageInstalled(String packageName) {
        try {
            PackageManager pm = getContext().getPackageManager();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                pm.getPackageInfo(packageName, PackageManager.PackageInfoFlags.of(0));
            } else {
                pm.getPackageInfo(packageName, 0);
            }
            return true;
        } catch (PackageManager.NameNotFoundException e) {
            return false;
        }
    }

    private boolean probeBillingSupported(String pkg, String action) {
        BillingConnection conn = bindBillingService(pkg, action);
        if (conn == null || conn.binder == null) {
            return false;
        }
        try {
            return isBillingSupported(conn.binder, getContext().getPackageName(), "inapp") == BILLING_RESULT_OK;
        } catch (Exception e) {
            return false;
        } finally {
            safeUnbind(conn.connection);
        }
    }

    private static class BillingConnection {
        final IBinder binder;
        final ServiceConnection connection;

        BillingConnection(IBinder binder, ServiceConnection connection) {
            this.binder = binder;
            this.connection = connection;
        }
    }

    private BillingConnection bindBillingService(String marketPkg, String action) {
        Intent intent = new Intent(action);
        intent.setPackage(marketPkg);
        AtomicReference<IBinder> ref = new AtomicReference<>();
        CountDownLatch latch = new CountDownLatch(1);

        ServiceConnection connection = new ServiceConnection() {
            @Override
            public void onServiceConnected(ComponentName name, IBinder service) {
                ref.set(service);
                latch.countDown();
            }

            @Override
            public void onServiceDisconnected(ComponentName name) {
                ref.set(null);
            }
        };

        try {
            boolean bound = getContext().bindService(intent, connection, Context.BIND_AUTO_CREATE);
            if (!bound) {
                safeUnbind(connection);
                return null;
            }
            latch.await(4, TimeUnit.SECONDS);
            IBinder binder = ref.get();
            if (binder == null) {
                safeUnbind(connection);
                return null;
            }
            return new BillingConnection(binder, connection);
        } catch (Exception ex) {
            safeUnbind(connection);
            return null;
        }
    }

    private void safeUnbind(ServiceConnection conn) {
        if (conn == null) return;
        try {
            getContext().unbindService(conn);
        } catch (Exception ignored) {
        }
    }

    private int isBillingSupported(IBinder binder, String packageName, String type) throws RemoteException {
        Parcel data = Parcel.obtain();
        Parcel reply = Parcel.obtain();
        try {
            data.writeInterfaceToken(IAB_DESCRIPTOR);
            data.writeInt(3);
            data.writeString(packageName);
            data.writeString(type);
            binder.transact(TX_IS_BILLING_SUPPORTED, data, reply, 0);
            reply.readException();
            return reply.readInt();
        } finally {
            reply.recycle();
            data.recycle();
        }
    }

    private Bundle getBuyIntent(IBinder binder, String packageName, String sku, String type, String developerPayload) throws RemoteException {
        Parcel data = Parcel.obtain();
        Parcel reply = Parcel.obtain();
        try {
            data.writeInterfaceToken(IAB_DESCRIPTOR);
            data.writeInt(3);
            data.writeString(packageName);
            data.writeString(sku);
            data.writeString(type);
            data.writeString(developerPayload != null ? developerPayload : "");
            binder.transact(TX_GET_BUY_INTENT, data, reply, 0);
            reply.readException();
            if (reply.readInt() != 0) {
                return Bundle.CREATOR.createFromParcel(reply);
            }
            return null;
        } finally {
            reply.recycle();
            data.recycle();
        }
    }

    private Bundle sendGetPurchases(IBinder binder, String packageName, String type) throws RemoteException {
        Parcel data = Parcel.obtain();
        Parcel reply = Parcel.obtain();
        try {
            data.writeInterfaceToken(IAB_DESCRIPTOR);
            data.writeInt(3);
            data.writeString(packageName);
            data.writeString(type);
            data.writeString(null);
            binder.transact(TX_GET_PURCHASES, data, reply, 0);
            reply.readException();
            if (reply.readInt() != 0) {
                return Bundle.CREATOR.createFromParcel(reply);
            }
            return null;
        } finally {
            reply.recycle();
            data.recycle();
        }
    }

    private int sendConsumePurchase(IBinder binder, String packageName, String purchaseToken) throws RemoteException {
        Parcel data = Parcel.obtain();
        Parcel reply = Parcel.obtain();
        try {
            data.writeInterfaceToken(IAB_DESCRIPTOR);
            data.writeInt(3);
            data.writeString(packageName);
            data.writeString(purchaseToken);
            binder.transact(TX_CONSUME_PURCHASE, data, reply, 0);
            reply.readException();
            return reply.readInt();
        } finally {
            reply.recycle();
            data.recycle();
        }
    }
}
