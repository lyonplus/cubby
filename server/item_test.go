package main

import (
	"encoding/json"
	"strings"
	"testing"
	"time"
)

func TestValidateItemAcceptsHouseholdAndTools(t *testing.T) {
	when := time.Date(2026, 12, 24, 3, 0, 0, 0, time.UTC)
	for _, typ := range []string{"clothes", "documents", "electronics", "groceries", "household", "tools", "furniture"} {
		it := Item{
			ID:        "id-" + typ,
			Type:      typ,
			Name:      "Sample " + typ,
			Quantity:  1,
			Fields:    json.RawMessage(`{}`),
			CreatedAt: when,
			UpdatedAt: when,
		}
		if err := validateItem(it, 0); err != nil {
			t.Fatalf("%s: %v", typ, err)
		}
	}

	bad := Item{
		ID:        "id-toys",
		Type:      "toys",
		Name:      "Blocks",
		Quantity:  1,
		Fields:    json.RawMessage(`{}`),
		CreatedAt: when,
		UpdatedAt: when,
	}
	err := validateItem(bad, 0)
	if err == nil || !strings.Contains(err.Error(), "type must be") {
		t.Fatalf("expected type error, got %v", err)
	}
	if !strings.Contains(err.Error(), "household") || !strings.Contains(err.Error(), "tools") || !strings.Contains(err.Error(), "furniture") {
		t.Fatalf("error should list new types: %v", err)
	}
}

func TestPushAcceptsHouseholdAndTools(t *testing.T) {
	store := NewMemoryStore()
	when := at(4)
	household := sampleItem("h1", when, "")
	household.Type = "household"
	household.Name = "Umbrella"
	household.Fields = json.RawMessage(`{"category":"personal","brand":"Muji"}`)
	tools := sampleItem("t1", when, "")
	tools.Type = "tools"
	tools.Name = "Drill"
	tools.Fields = json.RawMessage(`{"category":"power","serialNo":"SN-22","unit":"set"}`)

	res := mustPush(t, store, household, tools)
	if len(res) != 2 || res[0].Status != "accepted" || res[1].Status != "accepted" {
		t.Fatalf("push: %#v", res)
	}
	page := mustPull(t, store, 0, 10)
	if len(page.Items) != 2 {
		t.Fatalf("want 2 rows, got %d", len(page.Items))
	}
	got := map[string]string{}
	for _, it := range page.Items {
		got[it.ID] = it.Type
	}
	if got["h1"] != "household" || got["t1"] != "tools" {
		t.Fatalf("types: %#v", got)
	}
	for _, it := range page.Items {
		if it.ID != "t1" {
			continue
		}
		if !strings.Contains(string(it.Fields), `"unit":"set"`) && !strings.Contains(string(it.Fields), `"unit": "set"`) {
			t.Fatalf("tools unit should round-trip in fields: %s", it.Fields)
		}
	}
}

func TestPushAcceptsFurniture(t *testing.T) {
	store := NewMemoryStore()
	when := at(5)
	sofa := sampleItem("f1", when, "")
	sofa.Type = "furniture"
	sofa.Name = "Living room sofa"
	sofa.Fields = json.RawMessage(`{"subtype":"sofa","brand":"IKEA","dimensions":"W 228 x D 95 x H 83 cm","seats":"3"}`)

	res := mustPush(t, store, sofa)
	if len(res) != 1 || res[0].Status != "accepted" {
		t.Fatalf("push: %#v", res)
	}
	page := mustPull(t, store, 0, 10)
	if len(page.Items) != 1 {
		t.Fatalf("want 1 row, got %d", len(page.Items))
	}
	if page.Items[0].Type != "furniture" {
		t.Fatalf("type: %s", page.Items[0].Type)
	}
	if !strings.Contains(string(page.Items[0].Fields), `"subtype":"sofa"`) && !strings.Contains(string(page.Items[0].Fields), `"subtype": "sofa"`) {
		t.Fatalf("furniture subtype should round-trip in fields: %s", page.Items[0].Fields)
	}
}
