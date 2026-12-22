package com.wallet.application;

import java.math.BigDecimal;

public class PixRequestDTO {
    public String destinationKey;
    public String destinationCpf;
    public BigDecimal amount;
    public String idempotencyKey;
    public String infoPagador;
    public String txid;
}